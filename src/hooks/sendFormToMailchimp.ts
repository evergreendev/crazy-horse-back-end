import { createHash } from 'crypto'
import type { CollectionAfterChangeHook } from 'payload/types'
import type { FormSubmission } from 'payload/generated-types'
import { requestMailchimp } from '../mailchimp/formApi'

export const sendFormToMailchimp: CollectionAfterChangeHook<FormSubmission> = async ({
    doc, operation, req,
}) => {
    if (operation !== 'create' || !doc.form) return doc

    const { payload } = req
    try {
        const form = await payload.findByID({
            collection: 'forms',
            id: typeof doc.form === 'object' ? doc.form.id : doc.form,
            depth: 0,
            overrideAccess: true,
            req,
        })
        const audience = form.mailchimpAudienceId?.trim()
        const logContext = { formId: form.id, submissionId: doc.id }
        if (!audience) {
            payload.logger.info({ ...logContext, msg: 'Mailchimp sync skipped because the form has no audience' })
            return doc
        }

        const optInNames = form.fields?.flatMap((field) =>
            field.blockType === 'checkbox' && field.mailchimpOptIn ? [field.name] : [],
        ) ?? []
        const optedIn = doc.submissionData?.some(({ field, value }) => {
            const checked = typeof value === 'string' ? value.trim().toLowerCase() : value
            return [true, 'true', 'on', '1', 'yes'].includes(checked)
                && optInNames.includes(field)
        })
        if (!optedIn) {
            payload.logger.info({
                ...logContext,
                msg: optInNames.length
                    ? 'Mailchimp sync skipped because the opt-in checkbox was not checked'
                    : 'Mailchimp sync skipped because the form has no Mailchimp opt-in checkbox',
            })
            return doc
        }

        const values = new Map(doc.submissionData?.map(({ field, value }) => [field, value]))
        const mergeFields: Record<string, string | number> = {}
        let email = ''
        for (const field of form.fields || []) {
            if (!('name' in field)) continue
            const tag = field.mailchimpField?.trim().toUpperCase()
            const value = values.get(field.name)
            if (!tag || typeof value !== 'string' || !value.trim()) continue

            if (tag === 'EMAIL') {
                if (email) throw new Error('Map only one form field to EMAIL')
                email = value.trim().toLowerCase()
                continue
            }
            const numericValue = Number(value)
            mergeFields[tag] = field.blockType === 'number' && Number.isFinite(numericValue)
                ? numericValue
                : value
        }
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            throw new Error('Submission requires a valid field mapped to EMAIL')
        }

        const subscriberHash = createHash('md5').update(email).digest('hex')
        await requestMailchimp(`/lists/${encodeURIComponent(audience)}/members/${subscriberHash}`, {
            method: 'PUT',
            body: JSON.stringify({
                email_address: email,
                status_if_new: 'subscribed',
                status: 'subscribed',
                merge_fields: mergeFields,
            }),
        })
        payload.logger.info({ ...logContext, msg: 'Mailchimp accepted the form subscription' })
    } catch (error) {
        payload.logger.error(`Mailchimp sync failed for form submission ${doc.id}: ${error.message}`)
    }
    return doc
}

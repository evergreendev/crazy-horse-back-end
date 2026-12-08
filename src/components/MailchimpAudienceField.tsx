import React, { useEffect, useState } from 'react'
import { useField } from 'payload/components/forms'
import { useConfig } from 'payload/components/utilities'

export default function MailchimpAudienceField({ path, name, readOnly }: {
    path?: string
    name: string
    readOnly?: boolean
}) {
    const fieldPath = path || name
    const { value, setValue } = useField<string | null>({ path: fieldPath })
    const { serverURL, routes: { api } } = useConfig()
    const [audiences, setAudiences] = useState<{ id: string; name: string }[]>([])
    const [status, setStatus] = useState('Loading Mailchimp audiences…')

    useEffect(() => {
        const controller = new AbortController()
        fetch(`${serverURL}${api}/mailchimp-audiences`, {
            credentials: 'include',
            signal: controller.signal,
        }).then(async (response) => {
            if (!response.ok) throw new Error('Could not load Mailchimp audiences')
            const options = await response.json()
            setAudiences(options)
            setStatus(options.length ? '' : 'No Mailchimp audiences available.')
        }).catch(() => {
            if (!controller.signal.aborted) setStatus('Could not load Mailchimp audiences.')
        })
        return () => controller.abort()
    }, [serverURL, api])

    return (
        <div className="field-type select">
            <label className="field-label" htmlFor={fieldPath}>Mailchimp audience</label>
            <select
                id={fieldPath}
                value={value || ''}
                disabled={readOnly}
                onChange={(event) => setValue(event.target.value || null)}
            >
                <option value="">None</option>
                {value && !audiences.some(({ id }) => id === value) && (
                    <option value={value}>{value} (saved audience)</option>
                )}
                {audiences.map(({ id, name: audienceName }) => (
                    <option key={id} value={id}>{audienceName}</option>
                ))}
            </select>
            {status && <div role="status">{status}</div>}
        </div>
    )
}

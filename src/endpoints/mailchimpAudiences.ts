import type { Endpoint } from 'payload/config'
import { requestMailchimp } from '../mailchimp/formApi'

export const mailchimpAudiencesEndpoint: Endpoint = {
    path: '/mailchimp-audiences',
    method: 'get',
    handler: async (req, res) => {
        if (req.user?.role !== 'admin') return res.sendStatus(403)

        try {
            const audiences: { id: string; name: string }[] = []
            const count = 100
            for (let offset = 0; ; offset += count) {
                const response = await requestMailchimp(
                    `/lists?fields=lists.id,lists.name,total_items&count=${count}&offset=${offset}`,
                )
                const { lists, total_items } = await response.json()
                if (!Array.isArray(lists)) throw new Error('Invalid Mailchimp audiences response')
                audiences.push(...lists.map(({ id, name }) => ({ id, name })))
                if (lists.length < count || audiences.length >= total_items) break
            }
            res.json(audiences)
        } catch (error) {
            req.payload.logger.error(`Could not load Mailchimp audiences: ${error.message}`)
            res.sendStatus(502)
        }
    },
}

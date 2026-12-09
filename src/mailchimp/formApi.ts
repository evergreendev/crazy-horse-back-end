export async function requestMailchimp(path: string, init?: RequestInit) {
    const key = process.env.MAILCHIMP_API_KEY?.trim()
    const dataCenter = key?.match(/-(us\d+)$/)?.[1]
    if (!dataCenter) throw new Error('Set MAILCHIMP_API_KEY with its data center suffix')

    const response = await fetch(`https://${dataCenter}.api.mailchimp.com/3.0${path}`, {
        ...init,
        headers: {
            Authorization: `Basic ${Buffer.from(`forms:${key}`).toString('base64')}`,
            'Content-Type': 'application/json',
        },
        signal: AbortSignal.timeout(5000),
    })
    if (!response.ok) {
        const problem = await response.json().catch(() => null)
        const knownTitles = [
            'API Key Invalid', 'Authorization Failure', 'Forbidden', 'Invalid Resource',
            'Member Exists', 'Member In Compliance State', 'Resource Not Found',
        ]
        const title = knownTitles.includes(problem?.title) ? `: ${problem.title}` : ''
        const fields = Array.isArray(problem?.errors) ? problem.errors
            .map((error) => error?.field)
            .filter((field) => typeof field === 'string' && /^(email_address|status|merge_fields(?:\.[A-Z0-9_]{1,10})?)$/.test(field)) : []
        const fieldDetails = fields.length ? ` (fields: ${fields.join(', ')})` : ''
        throw new Error(`Mailchimp request failed (${response.status})${title}${fieldDetails}`)
    }
    return response
}

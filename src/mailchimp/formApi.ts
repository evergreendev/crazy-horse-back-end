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
    if (!response.ok) throw new Error(`Mailchimp request failed (${response.status})`)
    return response
}

/** What is missing or wrong in the settings. Names only, never values. */
export const settingProblems = (env = process.env) => {
    const problems = ['GOOGLE_CLIENT_ID', 'GOOGLE_CLIENT_SECRET'].filter(name => !env[name]).map(name => `${name} is empty`);
    if (String(env.AUTH_SECRET || '').length < 32) problems.push('AUTH_SECRET must be at least 32 characters');
    if (!/^https:\/\//.test(env.AUTH_BASE_URL || '')) problems.push('AUTH_BASE_URL must start with https://');
    if (!env.WAITLIST_FILE && !env.KV_REST_API_URL) problems.push('WAITLIST_FILE is empty');
    return problems;
};

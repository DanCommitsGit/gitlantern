// Like git@host:owner/repo.git. A one-letter host would be a Windows drive, as in C:\repos.
export const SCP_LIKE_URL = /^(?:[^@/]+@)?([^/\\:]{2,}):(?!\/\/)(.+)$/

/** The hosting sites GitLantern knows by host. */
export const SITE_NAMES: Partial<Record<string, string>> = {
    'github.com': 'GitHub',
    'gist.github.com': 'GitHub',
    'gitlab.com': 'GitLab',
    'bitbucket.org': 'Bitbucket',
    'codeberg.org': 'Codeberg',
    'git.sr.ht': 'SourceHut',
    'dev.azure.com': 'Azure DevOps',
    'huggingface.co': 'Hugging Face'
}

/** Hosts that git connects to and that serve no web pages, with the host that does. */
export const WEB_HOSTS: Partial<Record<string, string>> = {
    'ssh.github.com': 'github.com',
    'altssh.gitlab.com': 'gitlab.com',
    'altssh.bitbucket.org': 'bitbucket.org',
    'ssh.bitbucket.org': 'bitbucket.org',
    'hf.co': 'huggingface.co',
    'gitolite.kernel.org': 'git.kernel.org'
}

// Integration evidence is necessary for cleanup, but never grants filesystem ownership.
const sha = value => typeof value === 'string' && /^[a-f0-9]{40,64}$/.test(value);
const repositoryName = value => typeof value === 'string' && /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(value);

export function verifyWorktreeIntegration(expected, repository, pull) {
  const problems = [];
  if (!repositoryName(expected?.repository) || !Number.isSafeInteger(expected?.repositoryId) || expected.repositoryId < 1 ||
      !Number.isSafeInteger(expected?.pullNumber) || expected.pullNumber < 1 || !sha(expected?.head) ||
      typeof expected?.base !== 'string' || !expected.base) {
    return { valid: false, problems: ['Integration request is incomplete or invalid'] };
  }
  if (repository?.id !== expected.repositoryId || repository?.full_name !== expected.repository) problems.push('Repository identity does not match');
  if (pull?.number !== expected.pullNumber || pull?.base?.repo?.id !== expected.repositoryId || pull?.base?.repo?.full_name !== expected.repository) problems.push('Pull request repository does not match');
  if (pull?.merged !== true || pull?.state !== 'closed' || typeof pull?.merged_at !== 'string' || !sha(pull?.merge_commit_sha)) problems.push('Pull request merge is not verified');
  if (pull?.base?.ref !== expected.base) problems.push('Pull request target branch does not match');
  if (pull?.head?.sha !== expected.head) problems.push('Pull request head does not match the worktree');
  if (!Number.isSafeInteger(pull?.head?.repo?.id) || pull.head.repo.id !== expected.repositoryId) problems.push('Pull request head repository does not match');
  return { valid: problems.length === 0, problems };
}

// The caller must re-observe immediately before disposal; a saved result is not authority.
export async function observeWorktreeIntegration(expected, read) {
  const initial = verifyWorktreeIntegration(expected, null, null);
  if (initial.problems.includes('Integration request is incomplete or invalid')) return initial;
  try {
    const [repository, pull] = await Promise.all([
      read(`repos/${expected.repository}`),
      read(`repos/${expected.repository}/pulls/${expected.pullNumber}`),
    ]);
    const result = verifyWorktreeIntegration(expected, repository, pull);
    if (!result.valid) return result;
    const comparison = await read(`repos/${expected.repository}/compare/${pull.merge_commit_sha}...${encodeURIComponent(expected.base)}`);
    if (!['ahead', 'identical'].includes(comparison?.status)) return { valid: false, problems: ['Merge commit is not verified on the target branch'] };
    return { valid: true, problems: [] };
  } catch {
    return { valid: false, problems: ['Integration evidence is unavailable'] };
  }
}

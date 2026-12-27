// The app's own repository, which is private. A test that compares the page with the iPhone app's source runs only
// where BELAKU_REPO names a checkout of it, and shows as skipped elsewhere.
import { existsSync } from 'node:fs';
import { join } from 'node:path';

const repo = process.env.BELAKU_REPO ?? '';
export const LANTERN_SOURCE = join(repo, 'services', 'ios', 'Lantern', 'Sources', 'Lantern');
export const HAVE_APP = repo !== '' && existsSync(LANTERN_SOURCE);

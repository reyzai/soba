// In the folder of the settings. The builds stay here for the next start.
export const CACHE_FOLDER = 'node_modules/.cache/soba';

// The builds of the board of a team. The board of this computer can run beside it, and each one removes its old builds.
export const SHARE_FOLDER = 'node_modules/.cache/soba-share';

// The builds of `soba publish`, which no other command shows.
export const PUBLISH_FOLDER = 'node_modules/.cache/soba-publish';

// A build of the same sources is the same in each of them.
export const BUILD_FOLDERS = [CACHE_FOLDER, SHARE_FOLDER, PUBLISH_FOLDER];

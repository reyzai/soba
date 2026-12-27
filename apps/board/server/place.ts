import { z } from 'zod';

const MAX_LENGTH = 1024;

// A place on the board in the client's own form. The server keeps it as it is and never reads it.
export const PLACE = z.string().max(MAX_LENGTH);

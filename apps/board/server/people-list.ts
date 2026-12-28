import { z } from 'zod';

const PROJECT_PERSON = z.object({
  // Only where two people of the project have one name.
  email: z.string().optional(),
  id: z.string(),
  name: z.string(),
  photo: z.string().optional(),
});

export type ProjectPerson = z.infer<typeof PROJECT_PERSON>;

export const PEOPLE_LIST = z.object({ people: z.array(PROJECT_PERSON) });

export type PeopleList = z.infer<typeof PEOPLE_LIST>;

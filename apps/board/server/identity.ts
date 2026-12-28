// What everyone on a board sees of a person. The email address is for the person alone.
export interface PublicPerson {
  readonly id: string;
  readonly name: string;
  readonly photo: string | undefined;
}

export interface Person extends PublicPerson {
  readonly email: string;
}

export interface PersonIdentity {
  // The person is signed in for as long as their token holds.
  readonly expiresAt: number;
  readonly kind: 'person';
  readonly person: Person;
}

interface CiIdentity {
  readonly kind: 'ci';
}

export type Identity = CiIdentity | PersonIdentity;

// The sender of a request. On a computer they have no sign-in, so nothing here says when it ends.
export type Requester = CiIdentity | { readonly kind: 'person'; readonly person: PublicPerson };

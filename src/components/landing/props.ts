import type { ContactFields, InitialContactState } from '~/shared/contact';

/** What every version of the home page is given. */
export interface LandingProps {
  state: InitialContactState;
  fields: ContactFields;
  visitId: string;
}

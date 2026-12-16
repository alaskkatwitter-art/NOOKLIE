export const winterProfileOwner = 'be272a49-1f7b-49ca-998f-d265029f4b34';

// Midnight at the start of February in Brasília (UTC−03:00).
export const winterProfileEndsAt = Date.parse('2027-02-01T00:00:00-03:00');

export function winterProfileSeasonOpen(now = Date.now()) {
  return now < winterProfileEndsAt;
}

export function profileWinterEnabled(profileId: string, preference: boolean | undefined, seasonOpen: boolean) {
  return profileId === winterProfileOwner ? preference !== false : seasonOpen && preference === true;
}

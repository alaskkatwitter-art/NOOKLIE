const testers = new Set([
  'be272a49-1f7b-49ca-998f-d265029f4b34', // Bárbara
  'eefc06b0-b923-4d4c-aa24-2a0bc10a3a2e', // Ray
  '145959b8-4cb1-4ceb-a559-cc3401129e49', // Mari
  '5c55af8e-7e04-4673-988a-9805e3568ffe', // Tay
]);

export function canTestPlans(userId: string | null | undefined) {
  return typeof userId === 'string' && testers.has(userId);
}

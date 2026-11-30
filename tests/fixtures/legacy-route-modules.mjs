export const legacyDatabase = {
  getD1PreviewDatabase(feature) {
    if (feature !== 'auth') throw new Error('Unexpected D1 feature: ' + feature);
    return undefined;
  },
};

export function unusedModule(name) {
  return new Proxy({}, {
    get(_target, method) {
      throw new Error('Unexpected call in the Supabase fixture: ' + name + '.' + String(method));
    },
  });
}

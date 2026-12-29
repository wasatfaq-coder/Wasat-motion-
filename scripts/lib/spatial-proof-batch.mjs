// Independent real-render checks must not hide a second fault behind the
// first. Dependent checks still fail explicitly when their input is absent.
export function createSpatialProofBatch({onFailure = () => {}, getPhase = label => label} = {}) {
  const failures = [];
  return {
    failures,
    async attempt(label, check) {
      try { return await check(); }
      catch (error) {
        const failure = {phase:getPhase(label),message:String(error),stack:error?.stack};
        failures.push(failure);
        onFailure(failure);
        return undefined;
      }
    },
    assertComplete() {
      if(failures.length)throw new Error(failures.length+' spatial proof failure(s): '+failures.map(x=>x.phase).join('; '));
    },
  };
}

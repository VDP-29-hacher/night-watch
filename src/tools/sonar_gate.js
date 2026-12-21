async function sonarGate(sonarClient, prId) {
  // Polling is mocked in tests
  return await sonarClient.getQualityGateStatus(prId);
}
module.exports = { sonarGate };

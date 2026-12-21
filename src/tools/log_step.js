const { appendLogLine } = require('../log');
function logStep(file, stepObj) {
  appendLogLine(file, stepObj);
}
module.exports = { logStep };

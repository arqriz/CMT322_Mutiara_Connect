const app = require('./app');
const port = process.env.PORT || 3000;

// SEED_DEMO=1 adds the demo citizen and three sample reports if they are missing (safe to repeat).
if (process.env.SEED_DEMO === '1') require('./seed');

app.listen(port, function () { console.log('Mutiara Connect running on port ' + port); });

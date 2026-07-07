"use strict";

// Run the same Express app locally for testing without the Catalyst runtime:
//   npm install && npm start
// then open http://localhost:9000/health
const app = require("./index");
const port = process.env.PORT || 9000;
app.listen(port, () => console.log(`crime_api (local) listening on http://localhost:${port}`));

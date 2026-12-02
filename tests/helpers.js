// tests/helpers.js
// Starts a real SlotCraft server for the tests, on a free port with a temporary data folder.

const fs = require("fs");
const os = require("os");
const path = require("path");
const net = require("net");
const { spawn } = require("child_process");

// Asks the operating system for a port nobody is using.
function findFreePort() {
  return new Promise(function (resolve) {
    const probe = net.createServer();
    probe.listen(0, function () {
      const port = probe.address().port;
      probe.close(function () {
        resolve(port);
      });
    });
  });
}

// Starts server.js and waits until it prints "running".
// extraEnv: more environment variables for this server, e.g. { RATE_LIMIT_MAX: "3" }.
async function startServer(extraEnv) {
  const port = await findFreePort();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "slotcraft-test-"));
  const child = spawn(process.execPath, ["server.js"], {
    cwd: path.join(__dirname, ".."),
    env: {
      ...process.env,
      PORT: String(port),
      DATA_DIR: dataDir,
      SESSION_SECRET: "test-secret",
      RATE_LIMIT_MAX: "1000", // high, so ordinary tests are never throttled
      ...extraEnv,
    },
  });

  await new Promise(function (resolve, reject) {
    child.stdout.on("data", function (chunk) {
      if (chunk.toString().includes("running")) {
        resolve();
      }
    });
    child.on("exit", function (code) {
      reject(new Error("The server stopped before starting (exit code " + code + ")."));
    });
  });

  const baseUrl = "http://localhost:" + port;

  // Sends one request. Returns { status, data, cookie, headers }.
  // cookie: pass the one you got from register/login to act as that owner.
  async function request(method, url, body, cookie) {
    const options = { method: method, headers: {}, redirect: "manual" };
    if (body !== undefined) {
      options.headers["Content-Type"] = "application/json";
      options.body = typeof body === "string" ? body : JSON.stringify(body);
    }
    if (cookie) {
      options.headers.Cookie = cookie;
    }
    const response = await fetch(baseUrl + url, options);
    const text = await response.text();
    let data = text;
    try {
      data = JSON.parse(text);
    } catch (error) {
      // not JSON (for example an HTML page): keep the text
    }
    const setCookie = response.headers.getSetCookie()[0];
    return {
      status: response.status,
      data: data,
      cookie: setCookie ? setCookie.split(";")[0] : cookie,
      headers: response.headers,
    };
  }

  // Reads one of the server's JSON files, e.g. readData("requests").
  function readData(name) {
    const file = path.join(dataDir, name + ".json");
    if (!fs.existsSync(file)) {
      return [];
    }
    return JSON.parse(fs.readFileSync(file, "utf8"));
  }

  // Replaces one of the server's JSON files with this exact text (e.g. to corrupt it).
  function writeRaw(name, text) {
    fs.writeFileSync(path.join(dataDir, name + ".json"), text);
  }

  // Stops the server and deletes the temporary folder.
  async function stop() {
    child.removeAllListeners("exit");
    // A server that crashed has already exited: waiting for "exit" would hang forever.
    if (child.exitCode === null && child.signalCode === null) {
      const exited = new Promise(function (resolve) {
        child.once("exit", resolve);
      });
      child.kill();
      await exited;
    }
    fs.rmSync(dataDir, { recursive: true, force: true });
  }

  return { baseUrl, dataDir, request, readData, writeRaw, stop };
}

// Registers a new owner and returns { cookie, slug }.
async function registerOwner(server, email, businessName) {
  const result = await server.request("POST", "/api/auth/register", {
    name: "Test Owner",
    businessName: businessName,
    email: email,
    password: "test12345",
  });
  return { cookie: result.cookie, slug: result.data.slug };
}

module.exports = { startServer, registerOwner };

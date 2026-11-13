// js/common.js
// Helpers shared by every page (loaded before each page's own script).

// Same email pattern as the server. The server checks everything again.
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Sends data to our server and waits for the answer.
// Never throws. Always returns { ok, status, data }:
//   ok:     true if the server said "success"
//   status: the HTTP status code (0 = server not reachable)
//   data:   the JSON object the server sent back
async function sendToServer(method, url, data) {
  const options = { method: method, headers: {} };
  if (data !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(data); // object -> JSON text
  }

  let response;
  try {
    response = await fetch(url, options);
  } catch (error) {
    return {
      ok: false,
      status: 0,
      data: { errors: ["Cannot reach the server. Check that it is running and try again."] },
    };
  }

  let body = {};
  try {
    body = await response.json(); // JSON text -> object
  } catch (error) {
    body = {}; // the server sent something that is not JSON
  }
  return { ok: response.ok, status: response.status, data: body };
}

// The list of error messages from a failed result.
function errorsFrom(result) {
  if (result.data && Array.isArray(result.data.errors)) {
    return result.data.errors;
  }
  return ["Something went wrong. Please try again."];
}

// Shows a list of messages in the box with this id.
// kind is "error" or "success" (picks the CSS colour).
// textContent (never innerHTML) so typed text can't run as code.
function showMessages(boxId, messages, kind) {
  const box = document.getElementById(boxId);
  box.textContent = ""; // remove old messages
  const list = document.createElement("ul");
  for (const message of messages) {
    const item = document.createElement("li");
    item.textContent = message;
    list.appendChild(item);
  }
  box.appendChild(list);
  box.className = "message " + kind;
  box.hidden = false;
}

function hideMessages(boxId) {
  const box = document.getElementById(boxId);
  box.textContent = "";
  box.hidden = true;
}

// The trimmed value of the input with this id.
function valueOf(id) {
  return document.getElementById(id).value.trim();
}


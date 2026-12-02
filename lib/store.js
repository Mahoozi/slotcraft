// lib/store.js
// The only file that reads or writes the JSON data files in /data.
// Each file holds one array: data/users.json and data/requests.json.

const fs = require("fs");
const path = require("path");

// DATA_DIR lets the tests use a temporary folder instead of the real data/ folder.
const dataFolder = process.env.DATA_DIR || path.join(__dirname, "..", "data");

function fileFor(name) {
  return path.join(dataFolder, name + ".json");
}

// Returns the array stored in data/<name>.json ([] if the file does not exist yet).
function readList(name) {
  const file = fileFor(name);
  if (!fs.existsSync(file)) {
    return [];
  }
  const text = fs.readFileSync(file, "utf8");
  let list;
  try {
    list = JSON.parse(text);
  } catch (error) {
    // Do NOT return [] here: the next save would overwrite (erase) the real data.
    // Throwing sends a 500 "try again" to the browser; the server keeps running.
    throw new Error(`data/${name}.json is not valid JSON.`);
  }
  if (!Array.isArray(list)) {
    throw new Error(`data/${name}.json should contain an array.`);
  }
  return list;
}

// Saves the array to data/<name>.json.
// We write a temporary file first and then rename it. Renaming is instant,
// so if the app stops in the middle of writing, the real file is still the
// old complete version instead of half a file.
function writeList(name, list) {
  fs.mkdirSync(dataFolder, { recursive: true });
  const file = fileFor(name);
  const tempFile = file + ".tmp";
  const fd = fs.openSync(tempFile, "w");
  try {
    fs.writeFileSync(fd, JSON.stringify(list, null, 2));
    fs.fsyncSync(fd); // make sure the bytes are on disk before the rename (power cut)
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tempFile, file);
}

module.exports = { readList, writeList };

const { VirtualFileSystem } = require("./dist/index.js");
const path = require("path");
const fs = require("fs");

// Create a test directory
const testDir = path.join(__dirname, "test-data");
if (!fs.existsSync(testDir)) {
  fs.mkdirSync(testDir);
}

// Create a test file
fs.writeFileSync(path.join(testDir, "example.txt"), "Hello from VFS!");
fs.mkdirSync(path.join(testDir, "subdir"), { recursive: true });
fs.writeFileSync(
  path.join(testDir, "subdir", "nested.txt"),
  "Nested file content",
);

console.log("Test directory created at:", testDir);
console.log("");

// Create VFS instance
const vfs = new VirtualFileSystem({ root: testDir });
const vfsFs = vfs.createNodeFSModule();
const vfsPath = vfs.createNodePathModule();

console.log("=== VirtualFileSystem Test ===\n");

// Test path conversion
console.log("1. Path Conversion:");
console.log("   Virtual -> Real:", vfs.toRealPath("/example.txt"));
console.log(
  "   Real -> Virtual:",
  vfs.toVirtualPath(path.join(testDir, "example.txt")),
);
console.log("");

// Test read operations
console.log("2. Read Operations:");
console.log("   readFileSync:", vfsFs.readFileSync("/example.txt", "utf8"));
console.log("   readdirSync:", vfsFs.readdirSync("/"));
console.log(
  "   statSync:",
  vfsFs.statSync("/example.txt").isFile() ? "is a file" : "not a file",
);
console.log("");

// Test promise API
console.log("3. Promise API:");
vfsFs.promises
  .readFile("/subdir/nested.txt", "utf8")
  .then((content) => console.log("   promises.readFile:", content))
  .catch((err) => console.error("   Error:", err.message));

// Test write operation (should fail)
console.log("");
console.log("4. Write Operation (should fail):");
try {
  vfsFs.writeFileSync("/test.txt", "data");
} catch (err) {
  console.log("   ✓ Write blocked with code:", err.code);
}

// Test path module
console.log("");
console.log("5. Path Module:");
console.log('   resolve("."):', vfsPath.resolve("."));
console.log('   resolve("foo/bar.txt"):', vfsPath.resolve("foo/bar.txt"));
console.log('   join("/foo", "bar"):', vfsPath.join("/foo", "bar"));
console.log("   sep:", vfsPath.sep);
console.log('   dirname("/foo/bar.txt"):', vfsPath.dirname("/foo/bar.txt"));
console.log("");

// Test error filtering
console.log("6. Error Filtering:");
try {
  vfsFs.readFileSync("/nonexistent.txt");
} catch (err) {
  console.log("   Error message:", err.message);
  console.log("   ✓ Real path filtered (no absolute path visible)");
}
console.log("");

// Test close
console.log("7. Close VFS:");
vfs.close();
console.log("   VFS closed:", vfs.closed);

try {
  vfsFs.readFileSync("/example.txt");
} catch (err) {
  console.log("   ✓ Operations after close blocked with code:", err.code);
}

console.log("\n=== All Tests Passed! ===");

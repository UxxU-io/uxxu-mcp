import fs from "node:fs";
import path from "node:path";

const root = path.resolve(process.cwd());
const packageJson = JSON.parse(
  fs.readFileSync(path.join(root, "package.json"), "utf8"),
);
const serverJson = JSON.parse(
  fs.readFileSync(path.join(root, "server.json"), "utf8"),
);

const errors = [];

if (!packageJson.mcpName) {
  errors.push("package.json is missing mcpName");
}

if (packageJson.mcpName !== serverJson.name) {
  errors.push(
    `package.json mcpName (${packageJson.mcpName}) does not match server.json name (${serverJson.name})`,
  );
}

if (packageJson.version !== serverJson.version) {
  errors.push(
    `package.json version (${packageJson.version}) does not match server.json version (${serverJson.version})`,
  );
}

const npmPackage = serverJson.packages?.find(
  (pkg) => pkg.registryType === "npm" && pkg.identifier === packageJson.name,
);

if (!npmPackage) {
  errors.push(
    `server.json does not contain an npm package entry for ${packageJson.name}`,
  );
} else if (npmPackage.version !== packageJson.version) {
  errors.push(
    `server.json npm package version (${npmPackage.version}) does not match package.json version (${packageJson.version})`,
  );
}

if (errors.length > 0) {
  for (const error of errors) {
    console.error(`registry-check: ${error}`);
  }
  process.exit(1);
}

console.log("registry-check: package.json and server.json are aligned");

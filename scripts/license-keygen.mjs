import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const keyPath = process.env.LICENSE_PRIVATE_KEY || path.join(process.env.USERPROFILE || process.env.HOME || ".", ".remindme", "license-private.pem");
const args = process.argv.slice(2);
if (args[0] === "--generate") {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("ed25519");
  fs.writeFileSync(keyPath, privateKey.export({ type: "pkcs8", format: "pem" }));
  const jwk = publicKey.export({ format: "jwk" });
  console.log("private:", keyPath);
  console.log("publicHex:", Buffer.from(jwk.x, "base64url").toString("hex"));
  process.exit(0);
}
const privateKey = fs.readFileSync(keyPath);
const payload = {
  v: 1,
  plan: "pro",
  id: args[0] || `pro-${Date.now()}`,
  issued: new Date().toISOString().slice(0, 10),
  expires: args[1] ? Number(args[1]) : null
};
const data = Buffer.from(JSON.stringify(payload));
const signature = crypto.sign(null, data, privateKey);
console.log(`RM1.${data.toString("base64url")}.${signature.toString("base64url")}`);
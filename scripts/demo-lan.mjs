import { spawn } from "node:child_process";
import { networkInterfaces } from "node:os";

function lanAddress() {
  const candidates = Object.entries(networkInterfaces()).flatMap(([name, addresses]) =>
    (addresses || [])
      .filter((address) => address.family === "IPv4" && !address.internal)
      .map((address) => ({ name, address: address.address })),
  );
  return candidates.find(({ name }) => name === "en0")?.address || candidates[0]?.address;
}

const address = process.env.PHONEKEY_LAN_HOST || lanAddress();
if (!address) {
  console.error("PhoneKey could not find a LAN address. Connect to Wi-Fi or set PHONEKEY_LAN_HOST.");
  process.exit(1);
}

const siteOrigin = `http://${address}:3000`;
const relayOrigin = `http://${address}:8787`;
const environment = {
  ...process.env,
  NEXT_PUBLIC_SITE_URL: siteOrigin,
  NEXT_PUBLIC_PHONEKEY_RELAY_URL: relayOrigin,
  PHONEKEY_ALLOWED_ORIGINS: [siteOrigin, "http://localhost:3000", "http://127.0.0.1:3000"].join(","),
};

console.log(`\nPhoneKey iPhone demo\nMac:    http://localhost:3000\niPhone: ${siteOrigin}\n`);
console.log("Keep this terminal open and connect both devices to the same Wi-Fi.\n");

const children = [
  spawn("npm", ["run", "relay"], { env: environment, stdio: "inherit" }),
  spawn("npm", ["run", "dev", "--", "--hostname", address], { env: environment, stdio: "inherit" }),
];

function shutdown(signal = "SIGTERM") {
  for (const child of children) if (!child.killed) child.kill(signal);
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => { shutdown(signal); process.exit(0); });
}

for (const child of children) {
  child.on("exit", (code) => {
    if (code && code !== 0) {
      shutdown();
      process.exit(code);
    }
  });
}

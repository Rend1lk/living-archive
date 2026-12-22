const os = require('os');

// Адрес компьютера в домашней сети. У Expo его брать нельзя: в режиме туннеля там адрес туннеля.
const lanAddress = () =>
  Object.entries(os.networkInterfaces())
    .filter(([name]) => !/^(docker|br-|veth|virbr|vEthernet|tun|tap|utun)/.test(name))
    .flatMap(([, list]) => list)
    .find((a) => a.family === 'IPv4' && !a.internal)?.address ?? 'localhost';

module.exports = ({ config }) => ({
  ...config,
  extra: {
    ...config.extra,
    serverUrl: process.env.SERVER_URL || `http://${lanAddress()}:8000`,
  },
});

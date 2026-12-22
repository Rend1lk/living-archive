# Приложение

React Native и TypeScript, Expo SDK 58, Expo Router.

    npm install
    npm start

Сначала запустите сервер из `../server`. Адрес компьютера Expo определяет при старте: сменилась сеть, перезапустите его. Другой адрес сервера: `SERVER_URL=http://... npm start`.

Откройте Expo Go на телефоне и отсканируйте QR-код. Телефон и компьютер должны быть в одной сети Wi-Fi. Веб-версия для разработки: `npm run web` (в ней нет видеоаватара).

- `src/app/`: экраны
- `src/components/`: общие элементы
- `src/lib/`: запросы к серверу, состояние, звук, запись

Проверка: `npm run typecheck` и `npx expo-doctor`

# Приложение

React Native и TypeScript, Expo SDK 58, Expo Router.

    npm install
    npm start

Приложение обращается к серверу https://api.aiogramer.dev/invu, адрес задан в `src/lib/connection.ts`. Для разработки со своим сервером из `../server`: `EXPO_PUBLIC_SERVER_URL=http://<адрес компьютера>:8000 npm start`.

Откройте Expo Go на телефоне и отсканируйте QR-код. Телефон и компьютер должны быть в одной сети Wi-Fi, иначе запускайте `npx expo start --tunnel`.

Веб-версия для разработки: `npm run web` (в ней нет видеоаватара).

- `src/app/`: экраны
- `src/components/`: общие элементы
- `src/lib/`: запросы к серверу (`api.ts`, хуки React Query в `queries.ts`), состояние, звук, запись

Проверка: `npm run typecheck` и `npx expo-doctor`

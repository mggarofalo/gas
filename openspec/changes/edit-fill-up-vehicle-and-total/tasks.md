## 1. API

- [x] 1.1 `PUT /api/fill-ups/{id}` accepts `vehicleId`, checked against the caller's household; integration tests cover a household vehicle, another household's vehicle and a malformed id

## 2. Web app

- [x] 2.1 `EditFillUp.tsx` sends `vehicleId`, takes total price and price per gallon with calculated gallons, and sends the three only when total or price changed; `tests/frontend/routes/EditFillUp.test.tsx` covers both cases
- [x] 2.2 The vehicle select includes the fill-up's own vehicle when inactive, the form populates after vehicles load, and `gallons` is left out when it can't be calculated; tests cover both

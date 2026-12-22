// Which vehicle models come with the first download. The builders (assets/src/cars*.py) write whole sets; tools/split-cars.mjs
// puts START and the shared wheels in assets/models/cars.glb (behind the loading screen) and every other type in its own
// assets/models/cars/<key>.glb, fetched once play has begun or the moment one is needed (carmodel.js needType). So the first
// download holds what the first street needs: everyday traffic, the police and the starter job's scooter and van.
export const START = 'sedan hatch suv pickup minivan van taxi police compact wagon crossover compsedan sedan90 beater sports truck bike scooter'.split(' ');
// fetched in the background, in this order (what's seen most first); the rest only on demand: boats, aircraft, the farm's and
// the surplus yard's machines, karts and carts
export const NEXT = ('policesuv interceptor sheriff fullsuv coupe luxury oldpickup suv90 evsedan muscle cargovan workvan bus hothatch offroad ambulance fire dually lifted semi stepvan ' +
  'convertible pony muscle70 classic landyacht garbage tow schoolbus dump mixer bucket rollback stake farmtruck shuttle supercar gt drift lowrider cruiser sportbike rv icecream limo ' +
  'keitruck vroadster dirtbike donk rally hearse stretchsuv partybus monster').split(' ');

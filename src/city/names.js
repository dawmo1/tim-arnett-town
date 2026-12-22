// Live text atlas for anything that needs a real name: street-name blades (real OSM street names), stop signs,
// shop and pylon signs (real local names; national chains get a parody name), ghost signs and neon blades.
// One 1024 x 2048 canvas texture (128 slots of 256 x 64); tiles hold slots while built and free them on unload.
import * as THREE from 'three';

const W = 1024, H = 2048, SW = 256, SH = 64, COLS = W / SW, N = COLS * (H / SH);
let canvas = null, g = null;
export const NAMES = { tex: null, dirty: false };
const slots = new Map(); // key -> {i, refs:Set}
const lru = []; // keys with no refs, oldest first (still drawn, so they can come back for free)
let next = 0;
const fresh = new Set(); // slots drawn since the last upload
let renderer = null, slotCanvas = null, slotTex = null;
export function setNamesRenderer(r) { renderer = r; }
function init() {
  if (canvas) return;
  canvas = document.createElement('canvas'); canvas.width = W; canvas.height = H;
  g = canvas.getContext('2d');
  NAMES.tex = new THREE.CanvasTexture(canvas); NAMES.tex.colorSpace = THREE.SRGBColorSpace; NAMES.tex.anisotropy = 4;
}
export const nameTexture = () => { init(); return NAMES.tex; };

// Chains -> parody names (no real logos). Local QC names are kept as they are.
// Every pattern is anchored: a whole word (\b), and the short or common words at the start of the name (^), so a
// local place that only contains the letters keeps its name (Masonic Temple was "Sonik", the Bix bandshell "Shellco").
// An entry with a third value `true` swaps only the brand inside the name ("Comfort Inn & Suites Davenport" ->
// "Comfy Inn & Suites Davenport"); the rest give the whole parody. The first match wins, so longer names go first.
// `node tools/check-parody.mjs` prints every map name the table changes: look the list over after editing it.
const PARODY = [
  [/^aldi('?s)?-kohls-target$/i, "Alde-Cole's-Bullseye"], [/^dunkin - aldi shelter$/i, "Dunkem' - Alde Shelter"], [/\bcaesars rewards\b/i, 'The Lucky Arnett'], // (bus stops; the casino's long name)
  // food
  [/\bmcdonald'?s\b/i, "McDuffy's"], [/\bburger king\b/i, 'Burger Baron'], [/^wendy'?s\b/i, "Windy's"], [/\btaco bell\b/i, 'Taco Bill'], [/^kfc\b|\bkentucky fried\b/i, "Colonel Cluck's"],
  [/^subway\b/i, 'Soobway'], [/\bculver'?s\b/i, "Culvert's"], [/\bpanera\b/i, 'Panero Bread'], [/\bapplebee'?s\b/i, "Applebottom's"], [/\bbuffalo wild\b/i, 'Bison Wild Wings'],
  [/\bdairy queen\b|^dq\b/i, 'Dairy Duchess'], [/\bstarbucks\b/i, 'Starbeans'], [/^dunkin\b/i, "Dunkem'"], [/^arby'?s\b/i, "Artie's"], [/^sonic\b/i, 'Sonik'], [/\bpizza hut\b/i, 'Pizza Hutch'],
  [/^domino'?s\b/i, "Dom's Pizza"], [/\bpapa john'?s\b/i, "Papa Juan's"], [/\bjimmy john'?s\b/i, "Jimmy Jim's"], [/\bchick-?fil-?a\b/i, 'Chick-n-Fil'], [/\bolive garden\b/i, 'Olive Yard'],
  [/\bred lobster\b/i, 'Red Crawdad'], [/\btexas roadhouse\b/i, 'Iowa Roadhouse'], [/^ihop\b/i, 'IHOB'], [/^denny'?s\b/i, "Lenny's"], [/^perkins\b/i, "Perky's"], [/^hardee'?s\b/i, "Hardy's"],
  [/^popeyes\b/i, "Poppa's Chicken"], [/\bfive guys\b/i, 'Six Guys'], [/^qdoba\b/i, 'Qbodo'], [/^chipotle\b/i, 'Chipotlé'], [/\bjersey mike'?s\b/i, "Jersey Mick's"], [/\bscooter'?s coffee\b/i, "Scootin' Coffee"],
  [/\bcheckers\b/i, 'Checkmates'], [/\bvillage inn\b/i, 'Villager Inn'], [/\bsteak ?'?n'? ?shake\b/i, "Steak 'n Quake"], [/\bpanda express\b/i, 'Panda Expresso'], [/^freddy'?s\b/i, "Teddy's Custard"],
  [/\braising cane'?s\b/i, "Razing Cain's"], [/^portillo'?s\b/i, "Portello's"], [/\bdave (&|and) buster'?s\b/i, 'Dave & Busted'], [/\bhawaiian bro'?s\b/i, "Hawaiian Bruh's"], [/\blittle caesars?\b/i, 'Little Geezers'],
  [/^huhot\b/i, 'HoHot Mongolian Grill'], [/\bnoodles (&|and) company\b/i, 'Noodles & Comrades'], [/\bnothing bundt\b/i, 'Nothing But Cakes'], [/\bdave'?s hot chicken\b/i, "Dan's Hot Chicken"],
  [/^fazoli'?s\b/i, "Fazooli's"], [/\bpizza ranch\b/i, 'Pizza Range'], [/^bruegger'?s\b/i, "Brugger's Bagels"], [/\bred robin\b/i, 'Red Rubin'], [/^chili'?s\b/i, "Chilly's"], [/^hooters\b/i, 'Hollers'],
  [/\bpapa murphy'?s\b/i, "Papa Murky's"], [/\bteriyaki madness\b/i, 'Teriyaki Sadness'], [/\blong john silver'?s\b/i, "Short John Silver's"], [/\bcracker barrel\b/i, 'Cracker Barrow'],
  [/^maid-?rite\b/i, 'Made-Right'], [/^taco john'?s\b/i, "Taco Jim's"], [/^blimpie\b/i, 'Blimpy'], [/\bdunn brothers\b/i, 'Done Brothers Coffee'], [/\bfamous dave'?s\b/i, "Infamous Dave's"],
  [/\bmcalister'?s\b/i, "McAllaster's Deli"], [/\bmission bbq\b/i, 'Mission BBQue'], [/\bfannie may\b/i, 'Fanny Mae Candies'], [/^granite city( brewery)?$/i, 'Marble City Brewery'],
  // groceries, stores and shopping
  [/^hy-?vee\b/i, 'Hi-Vue'], [/\bwal-?mart\b/i, 'ValuMart'], [/^target\b/i, 'Bullseye'], [/^casey['’]?s\b/i, "Cassie's"], [/\bkwik ?(star|trip)\b/i, 'Quik Starr'], [/\bquik ?trip\b/i, 'QuickTrek'],
  [/^menards\b/i, "Menardo's"], [/\bhobby lobby\b/i, 'Hobby Hut'], [/^kohl'?s\b/i, "Cole's"], [/^fareway\b/i, 'Fairaway'], [/\bwalgreen'?s?\b/i, 'Walgrove'], [/^cvs\b/i, 'CVX Pharmacy'],
  [/\bhome depot\b/i, 'Home Deport'], [/^lowe'?s\b/i, 'Lowe-Down'], [/\bbest buy\b/i, 'Best Bye'], [/^aldi\b/i, 'Alde'], [/^costco\b/i, 'Costwho'], [/\bsam'?s club\b/i, "Stan's Club"],
  [/\bdollar general\b/i, 'Dollar Generic'], [/\bdollar tree\b/i, 'Dollar Shrub'], [/\bfamily dollar\b/i, 'Family Dime'], [/^autozone\b/i, 'AutoZoned'], [/\bo'?reilly auto\b/i, "O'Really Auto"],
  [/\badvance auto\b/i, 'Advanced Auto'], [/^napa auto\b/i, 'NAPPA Auto Parts'], [/^carquest\b/i, 'CarQuess Auto Parts'], [/\bold navy\b/i, 'Old Army'], [/^petsmart\b/i, 'PetSmarts'], [/^petco\b/i, 'PetCo-op'],
  [/^ulta\b/i, 'Ultra Beauty'], [/\btj ?maxx\b/i, 'TJ Maxed'], [/^goodwill\b/i, 'Goodwell'], [/\bblain'?s farm\b/i, "Blane's Farm & Field"], [/^dillard'?s\b/i, "Dullard's"], [/^jc ?penney\b/i, 'JC Pennies'],
  [/\bharbor freight\b/i, 'Harbor Fright Tools'], [/\bace hardware\b/i, 'Ace-ish Hardware'], [/^amazon\b/i, 'Amazin'], [/^gordmans\b/i, 'Gourdmans'], [/\bvitamin shoppe\b/i, 'Vitamin Shack'],
  [/\bsleep number\b/i, 'Sleep Digit'], [/\bmattress firm\b/i, 'Mattress Firmish'], [/^homegoods\b/i, 'HomeBads'], [/^la-?z-?boy\b/i, 'La-Z-Guy'], [/^staples$/i, 'Staplers'], [/\bgolf galaxy\b/i, 'Golf Galactic'],
  [/^dick'?s (sporting|house of sport)/i, "Rick's Sporting Goods"], [/^burlington$/i, 'Burlingtown Coat'], [/\bbooks-a-million\b/i, 'Books-A-Billion'], [/^michaels$/i, "Mikael's Crafts"], [/\bfive below\b/i, 'Six Below'],
  [/\btractor supply\b/i, 'Tractor Surplus'], [/^officemax\b/i, 'OfficeMin'], [/^ollie'?s\b/i, "Wally's Bargain Outlet"], [/^jewel-?osco\b/i, 'Jewel-Oslo'], [/\bsave-?a-?lot\b/i, 'Save-A-Little'],
  [/\bfresh thyme\b/i, 'Fresh Time Market'], [/\blumber liquidators\b/i, 'Lumber Liquefiers'], [/\bflooring america\b/i, 'Flooring Amerigo'], [/\bdenver mattress\b/i, 'Dover Mattress'],
  [/\bpittsburgh paints\b/i, 'Pittsburgh Pains'], [/\bsherwin[- ]?williams\b/i, 'Sherwood-Willis'], [/\bslumberland\b/i, 'Slumberbland Furniture'], [/\bashley homestore\b/i, 'Smashley HomeStore'],
  [/^big lots\b/i, 'Big Plots'], [/\bdavid'?s bridal\b/i, "Dave's Bridal"], [/^dxl\b/i, 'DXXL Menswear'], [/\bgamestop\b/i, 'GameStopped'], [/\bgreat clips\b/i, 'Grate Clips'], [/\blane bryant\b/i, 'Lane Bryan'],
  [/\bmen'?s wearhouse\b/i, "Men's Wherehouse"], [/\bnatural grocers\b/i, 'Naturally Grocers'], [/\brent-a-center\b/i, 'Rent-A-Centre'], [/\bsally beauty\b/i, 'Sally Booty Supply'], [/\bshoe carnival\b/i, 'Shoe Circus'],
  [/^red wing\b/i, 'Red Thing Shoes'], [/^oreck\b/i, 'O-Wreck Vacuums'], [/\bkwik shop\b/i, 'Kwik-E Shop'], [/\bbatteries plus\b/i, 'Batteries Galore'], [/^sun tan city\b/i, 'Sun Tan Village'],
  [/\bmassage envy\b/i, 'Massage Jealousy'], [/\bcsl plasma\b/i, 'Plasma Pals'], [/\baspen dental\b/i, 'Aspirin Dental'],
  [/\bbarnes (&|and) noble\b/i, 'Barns & Nobel'], [/^talbots\b/i, "Tallboy's"], [/^sofa mart\b/i, 'Sofa Smart'], [/\bjos\.? a\.? bank\b/i, 'Joe S. A. Vault'], [/^casual male\b/i, 'Casual Mail'],
  [/^citi trends\b/i, 'City Trendz'], [/\bplanet fitness\b/i, 'Planet Fatness'], [/\btuesday morning\b/i, 'Wednesday Morning'], [/\bmusic-go-round\b/i, 'Music-Go-Around'], [/^catherines\b/i, "Kathryn's"],
  [/\bboost mobile\b/i, 'Boast Mobile'], [/\bshoe dept\b/i, 'Shoe Dept. Encore-ish'], [/\bwaddell (&|and) reed\b/i, 'Waddle & Reed'], [/^your pie\b/i, 'My Pie'], [/\bguitar center\b/i, 'Guitar Centre'],
  [/^disc replay\b/i, 'Disk Replay'], [/\banytime fitness\b/i, 'Sometime Fitness'], [/^cat scale\b/i, 'Kat Scale'], [/\bsnap fitness\b/i, 'Snapped Fitness'], [/^avis$/i, 'Avid Car Rental'], [/^budget$/i, 'Budgie Car Rental'],
  [/\bamerica'?s best contacts\b/i, "America's Bestest Contacts"], [/^cato$/i, 'Kato'], [/\bsport clips\b/i, 'Sport Snips'], [/\bbubba'?s 33\b/i, "Bubba's 34"], [/\bmister car wash\b/i, 'Mister Car Squash'],
  [/\bgodfather'?s pizza\b/i, "Godmother's Pizza"], [/^7 brew\b/i, '8 Brew'], [/\barthur murray\b/i, 'Arthur Hurray Dance Studio'], [/^hertz$/i, 'Hurts Car Rental'], [/^hallmark$/i, 'Hallmarked'],
  [/\bbath (&|and) body works\b/i, 'Bath & Body Jerks'], [/\bkay jewelers\b/i, 'Okay Jewelers'], [/^journeys$/i, 'Jurneys'], [/^rue ?21$/i, 'rue22'], [/^maurices$/i, "Maurice's"], [/\bhibbett sports\b/i, 'Hibbitt Sports'],
  [/^claire'?s$/i, "Clair's"], [/^mastercuts$/i, 'Mastercutz'], [/^ross$/i, 'Rose Dress for Less'], [/^cost cutters$/i, 'Cost Clippers'], [/^pancheros\b/i, "Panchito's"], [/\bjewel express\b/i, 'Jewel-Oslo Express'],
  [/^coinstar$/i, 'Coinstarr'], [/^cnbc$/i, 'CNBS'], [/\bherbalife\b/i, 'Herbalive', true], [/\bnational geographic\b/i, 'National Geografix', true], [/^american airlines$/i, 'Americant Airlines'],
  [/^allegiant airlines$/i, 'Allergent Airlines'], [/^united airlines$/i, 'Untied Airlines'], [/^delta airlines$/i, 'Delter Airlines'], [/\bkoa\b/i, 'KOALA', true], [/\bautograph collection\b/i, 'Autographed Collection', true],
  // gas, cars and trucks
  [/^shell\b/i, 'Shellco'], [/^bp\b/i, 'B&P Gas'], [/^marathon\b/i, 'Sprint Gas'], [/\bphillips 66\b/i, 'Fillips 66'], [/^amoco\b/i, 'Amogo'], [/\bkum ?& ?go\b|^maverik\b/i, 'Come & Go'],
  [/^7-?eleven\b/i, '6-Twelve'], [/^love'?s\b/i, "Like's Travel Stop"], [/\bmurphy usa\b/i, 'Murky USA'], [/^getgo\b/i, 'GetGone'], [/^flying j\b/i, 'Flying K'], [/^circle k\b/i, 'Circle Q'],
  [/^speedway$/i, 'Speedyway'], [/^sinclair$/i, 'Sinclaire Gas'], [/^conoco$/i, 'Conocold'], [/^sunoco$/i, 'Sunnoco'], [/^76$/i, '77'], [/\bgoodyear\b/i, 'Goodyeer', true], [/^midas$/i, 'Mightus Muffler'],
  [/^t-mobile\b/i, 'Tea-Mobile'], [/^mobil\b/i, 'Mobile Gas'],
  [/^u-?haul\b/i, 'U-Hall'], [/^valvoline\b/i, 'Valveline'], [/\bdiscount tire\b/i, 'Discount Tired'], [/^enterprise\b/i, 'Enterprize Rent-A-Car'], [/^firestone\b/i, 'Firestorm Auto'], [/\btake 5 oil\b/i, 'Take 6 Oil Change'],
  [/\btires plus\b/i, 'Tires Minus'], [/\bcaliber collision\b/i, 'Calibur Collision'], [/^ryder\b/i, 'Rider Truck Rental'], [/^peterbilt\b/i, 'Peterbuilt'], [/^car-x\b/i, 'Car-Y'], [/\bjiffy lube\b/i, 'Jiffy Goo'],
  [/\btommy'?s express\b/i, "Timmy's Express Car Wash"], [/\bsafelite\b/i, 'Safelight AutoGlass'], [/\btwo men and a truck\b/i, 'Two Guys and a Van'], [/\bunited rentals\b/i, 'Untied Rentals'],
  [/\bharley-?davidson\b/i, 'Hardly-Davidson'],
  [/\bhonda\b/i, 'Hondo', true], [/\btoyota\b/i, 'Toyoda', true], [/\bnissan\b/i, 'Nisson', true], [/\bhyundai\b/i, 'Hyundae', true], [/\bmitsubishi\b/i, 'Mitsubushi', true], [/\blexus\b/i, 'Lexis', true],
  [/\bkia\b/i, 'Kiya', true], [/\bmazda\b/i, 'Mazdo', true], [/\bbuick\b/i, 'Buik', true], [/\bgmc\b/i, 'GMG', true], [/\bchevrolet\b/i, 'Chevalier', true], [/\b(kunes|lindquist|ed morse) ford\b/i, '$1 Fjord', true],
  // hotels
  [/\bbest western\b/i, 'Best Eastern'], [/\bcomfort inn\b/i, 'Comfy Inn', true], [/\bmotel 6\b/i, 'Motel 7', true], [/\bdoubletree\b/i, 'TripleTree'], [/\bhilton garden inn\b/i, 'Hiltop Garden Inn', true],
  [/\bhome2 suites\b/i, 'Home3 Suites'], [/\bhomewood suites\b/i, 'Homewould Suites', true], [/\bsleep inn\b/i, 'Sleepy Inn', true], [/\bdays inn\b/i, 'Daze Inn', true], [/\bholiday inn\b/i, 'Holidaze Inn', true],
  [/\bfairfield inn\b/i, 'Fairly Field Inn', true], [/^sonesta\b/i, 'Sonestly', true], [/\becono lodge\b/i, 'Econo Lodged', true], [/^ramada\b/i, 'Ramadoo Inn', true], [/^courtyard\b/i, 'Yardcourt Inn'],
  [/^super 8\b/i, 'Super 9', true], [/\bstaybridge\b/i, 'Staybrig', true], [/\bradisson\b/i, 'Radishon', true], [/\bcandlewood suites\b/i, 'Candlewick Suites', true], [/\bhampton inn\b/i, 'Hamptown Inn', true],
  [/\bwoodspring suites\b/i, 'WoodSprung Suites', true], [/\bcountry inn (&|and) suites\b/i, 'County Inn & Suites', true], [/\bamerica'?s best inn\b/i, "America's Okayest Inn"], [/\bla quinta\b/i, 'La Quinto', true],
  [/^americinn\b/i, 'AmeriKinn', true], [/\bquality inn\b/i, 'Quantity Inn', true], [/\bhyatt (house|place)\b/i, 'Hiyatt $1', true], [/\bresidence inn\b/i, 'Residents Inn', true], [/^cambria hotel\b/i, 'Cambrian Hotel', true], [/^baymont inn\b/i, 'Bayment Inn', true],
  // banks, money, phones and the rest
  [/\bu\.? ?s\.? bank\b/i, 'U.S. Vault', true], [/\bwells fargo\b/i, 'Wells Cargo', true], [/^verizon\b/i, 'Verizone'], [/^at&t\b/i, 'AT&Tea'], [/\bu\.?s\.? cellular\b/i, 'U.S. Cellphone'],
  [/\bedward jones\b/i, 'Edwin Jones'], [/\bstate farm\b/i, 'Steak Farm Insurance'], [/\bamerican family ins/i, 'American Familia Insurance'], [/^h ?& ?r block\b/i, 'H&R Blocked'],
  [/\bold national bank\b/i, 'Old Notional Bank'], [/\bcheck into cash\b/i, 'Cash Into Checks'], [/\bonemain financial\b/i, 'OneDrain Financial'], [/\bgreat southern bank\b/i, 'Grate Southern Bank'],
  [/\bliberty tax\b/i, 'Liberty Taxing'], [/\bcharles schwab\b/i, 'Charles Swab'], [/^chase( bank)?$/i, 'Chaste Bank'], [/^ameriprise\b/i, 'Ameriprize Financial'], [/\bsentry insurance\b/i, 'Sentinel Insurance'],
  [/\bunited ?health ?care\b/i, 'Untied Health Care'], [/\bfedex\b/i, 'FedUp'], [/^mediacom\b/i, 'Mediocrecom'], [/\bpella windows\b/i, 'Pellet Windows and Doors'], [/\bxerox\b/i, 'Zerox', true],
  [/\bgordon food service\b/i, 'Gordo Food Service'], [/\bkraft heinz\b/i, 'Craft Hines'], [/\bnestl[eé] purina\b/i, 'Nestled Purrina'], [/^pepsi\b/i, 'Popsi Bottling Co.'], [/\btyson fresh\b/i, 'Bison Fresh Meats'],
  [/\bcinemark\b/i, 'Cinemarked'], [/^bally'?s\b/i, "Balmy's Quad Cities Casino"], [/^isle casino( hotel)?\b/i, 'The Lucky Arnett', true], [/^rhythm city( casino( resort)?)?\b/i, 'Rhythm Ditty Casino Resort', true], [/\bby hilton\b/i, 'by Hiltop', true], [/\bby wyndham\b/i, 'by Windham', true],
];
export function displayName(name) {
  if (!name) return '';
  let n = name.replace(/’/g, "'");
  for (const [re, p, part] of PARODY) if (re.test(n)) { if (!part) return p; n = n.replace(re, p); } // (part swaps add up: "Lujack Mazda-Kia")
  return n === name.replace(/’/g, "'") ? name : n;
}
// generic parody chains for pads with no name in the data (fast food along the strips)
export const STRIP_FOOD = ["McDuffy's", 'Burger Baron', "Windy's", 'Taco Bill', "Culvert's", 'Dairy Duchess', "Artie's", 'Soobway', "Colonel Cluck's", "Hardy's", 'Sonik', 'Pizza Hutch'];
// period ads painted on old brick walls (made-up and parody, no real brands)
export const GHOST = ['ARNETT DRY GOODS', 'BIX BEER - ON TAP', 'HOTEL  ROOMS $1', 'FURNITURE & STOVES', 'MISSISSIPPI FLOUR', 'FINE CIGARS 5¢', 'HARDWARE  PAINTS', 'LIVERY & FEED',
  'RIVER CITY BAKERY', 'DRINK QUAD COLA', 'BLUFF CITY LUMBER', 'PHOTOGRAPHS', 'STEAMBOAT COFFEE', 'GROCERIES MEATS', 'TIM ARNETT & SONS', 'HARNESS SHOP', 'OPERA HOUSE', 'DRUGS  SODA'];
const ABBR = [[/\bStreet\b/g, 'St'], [/\bAvenue\b/g, 'Ave'], [/\bRoad\b/g, 'Rd'], [/\bDrive\b/g, 'Dr'], [/\bBoulevard\b/g, 'Blvd'], [/\bCourt\b/g, 'Ct'], [/\bPlace\b/g, 'Pl'], [/\bLane\b/g, 'Ln'],
  [/\bParkway\b/g, 'Pkwy'], [/\bCircle\b/g, 'Cir'], [/\bTerrace\b/g, 'Ter'], [/\bHighway\b/g, 'Hwy'], [/^East\b/, 'E'], [/^West\b/, 'W'], [/^North\b/, 'N'], [/^South\b/, 'S']];
export const streetLabel = (n) => ABBR.reduce((s, [re, r]) => s.replace(re, r), n);

const PAL = [['#b71c1c', '#fff'], ['#0d47a1', '#fff'], ['#1b5e20', '#fff'], ['#212121', '#ffd54f'], ['#4a148c', '#fff'], ['#f9a825', '#212121'], ['#004d40', '#ffeb3b'], ['#e65100', '#fff'], ['#fafafa', '#c62828'], ['#263238', '#80deea']];
const NEON = ['#ff3d6e', '#3df2ff', '#ffe14d', '#7dff6a', '#ff8af0', '#ff9a3d'];
const hashS = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967296; };
function fitText(text, x, y, w, maxPx, weight = 'bold', fam = 'Arial Black, Arial') {
  let px = maxPx; g.font = `${weight} ${px}px ${fam}`;
  while (px > 10 && g.measureText(text).width > w) { px -= 2; g.font = `${weight} ${px}px ${fam}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, x, y);
}
function draw(i, style, text) {
  const x = (i % COLS) * SW, y = Math.floor(i / COLS) * SH, cx = x + SW / 2, cy = y + SH / 2, r = hashS(text);
  g.save(); g.beginPath(); g.rect(x, y, SW, SH); g.clip(); g.clearRect(x, y, SW, SH);
  if (style === 'street') {
    g.fillStyle = '#0d6b3c'; g.fillRect(x, y + 6, SW, SH - 12); g.strokeStyle = '#fff'; g.lineWidth = 3; g.strokeRect(x + 4, y + 9, SW - 8, SH - 18);
    g.fillStyle = '#fff'; fitText(streetLabel(text), cx, cy + 1, SW - 22, 34, 'bold', 'Arial');
  } else if (style === 'stop' || style === 'stopback') {
    // octagon in the middle 64 x 64 of the slot
    const R = 31, ox = cx, oy = cy; g.beginPath();
    for (let k = 0; k < 8; k++) { const a = Math.PI / 8 + (k * Math.PI) / 4; g.lineTo(ox + Math.cos(a) * R, oy + Math.sin(a) * R); }
    g.closePath(); g.fillStyle = style === 'stop' ? '#c8102e' : '#9a9a9a'; g.fill();
    if (style === 'stop') { g.strokeStyle = '#fff'; g.lineWidth = 2.5; g.stroke(); g.fillStyle = '#fff'; fitText('STOP', ox, oy + 1, 46, 17, 'bold', 'Arial'); }
  } else if (style === 'shop' || style === 'pole') {
    const [bg, fg] = PAL[Math.floor(r * PAL.length)];
    g.fillStyle = bg; g.fillRect(x + 2, y + 2, SW - 4, SH - 4); g.strokeStyle = fg; g.lineWidth = 3; g.strokeRect(x + 6, y + 6, SW - 12, SH - 12);
    g.fillStyle = fg; fitText(text.toUpperCase(), cx, cy + 1, SW - 24, 32);
  } else if (style === 'blade') {
    const c = NEON[Math.floor(r * NEON.length)];
    g.fillStyle = '#141414'; g.fillRect(x + 2, y + 4, SW - 4, SH - 8); g.strokeStyle = c; g.lineWidth = 3; g.strokeRect(x + 8, y + 9, SW - 16, SH - 18);
    g.shadowColor = c; g.shadowBlur = 8; g.fillStyle = c; fitText(text.toUpperCase(), cx, cy + 1, SW - 30, 28, 'bold', 'Arial');
  } else if (style === 'bigbox') {
    // channel letters straight on the facade (transparent between them)
    const bg = PAL[Math.floor(r * PAL.length)][0];
    g.fillStyle = bg === '#fafafa' || bg === '#212121' || bg === '#263238' ? '#c62828' : bg; fitText(text.toUpperCase(), cx, cy, SW - 10, 44);
  } else if (style === 'xbuck') {
    g.fillStyle = '#f4f4f4'; g.fillRect(x + 2, y + 8, SW - 4, SH - 16); g.strokeStyle = '#111'; g.lineWidth = 2; g.strokeRect(x + 5, y + 11, SW - 10, SH - 22);
    g.fillStyle = '#111'; fitText(text, cx, cy + 1, SW - 20, 26, 'bold', 'Arial');
  } else if (style === 'tower') {
    // a town's name painted on its water tower (transparent around the letters)
    g.fillStyle = '#1d3f73'; fitText(text, cx, cy + 2, SW - 8, 46, 'bold', 'Arial Black, Arial');
  } else if (style === 'ghost') {
    // faded paint on brick: cream letters in a frame, worn away in patches
    g.fillStyle = 'rgba(232,224,200,1)'; g.fillRect(x + 4, y + 4, SW - 8, 4); g.fillRect(x + 4, y + SH - 8, SW - 8, 4);
    fitText(text, cx, cy, SW - 20, 30, 'bold', 'Georgia, serif');
    g.globalCompositeOperation = 'destination-out';
    for (let k = 0; k < 140; k++) { const rr = hashS(text + k), r2 = hashS(k + text); g.fillStyle = `rgba(0,0,0,${0.5 + rr * 0.5})`; g.fillRect(x + rr * SW, y + r2 * SH, 2 + r2 * 9, 1 + rr * 4); }
  }
  g.restore();
}
// Get the uv box for a piece of text in a style, held by `owner` (a tile key). Returns [u0, v0, u1, v1] or null.
export function nameUV(style, text, owner) {
  init();
  const key = style + '|' + text;
  let s = slots.get(key);
  if (!s) {
    let i;
    if (next < N) i = next++;
    else { const old = lru.shift(); if (old === undefined) return null; i = slots.get(old).i; slots.delete(old); }
    s = { i, refs: new Set() }; slots.set(key, s);
    draw(i, style, text); NAMES.dirty = true; fresh.add(i);
  }
  if (!s.refs.size) { const k = lru.indexOf(key); if (k >= 0) lru.splice(k, 1); }
  s.refs.add(owner);
  const x = (s.i % COLS) * SW, y = Math.floor(s.i / COLS) * SH, e = 0.5; // half-texel inset
  return [(x + e) / W, 1 - (y + SH - e) / H, (x + SW - e) / W, 1 - (y + e) / H];
}
export function releaseNames(owner) {
  for (const [key, s] of slots) if (s.refs.delete(owner) && !s.refs.size) lru.push(key);
}
// Upload the new slots at most this often. Once the texture is on the graphics chip only the slots drawn since the last
// upload go up (256 x 64 each, then one mipmap pass), not the whole 1024 x 2048 canvas (8 MB and its mipmaps), which
// used to go up every half second or so while driving into new streets: a hitch on a weak graphics chip.
export function flushNames() {
  if (!NAMES.dirty || !NAMES.tex) return;
  NAMES.dirty = false;
  const tex = NAMES.tex, p = renderer?.properties.get(tex);
  if (!p || !p.__webglInit || p.__version !== tex.version || fresh.size > 24) { fresh.clear(); tex.needsUpdate = true; return; } // (first time, or a lot at once)
  if (!slotCanvas) { slotCanvas = document.createElement('canvas'); slotCanvas.width = SW; slotCanvas.height = SH; slotTex = new THREE.CanvasTexture(slotCanvas); }
  const sg = slotCanvas.getContext('2d'), mip = tex.generateMipmaps, pos = new THREE.Vector2();
  let n = fresh.size;
  try {
    for (const i of fresh) {
      const x = (i % COLS) * SW, y = Math.floor(i / COLS) * SH;
      sg.globalCompositeOperation = 'copy'; sg.drawImage(canvas, x, y, SW, SH, 0, 0, SW, SH);
      tex.generateMipmaps = mip && --n === 0; // (the mipmaps once, after the last slot)
      renderer.copyTextureToTexture(pos.set(x, tex.flipY ? H - y - SH : y), slotTex, tex); // (flipped: rows count from the bottom)
    }
  } catch { tex.needsUpdate = true; } finally { tex.generateMipmaps = mip; fresh.clear(); }
}

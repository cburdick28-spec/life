// Countries, cities and name pools. Real countries are fine; all people are randomly generated.

export type NamePool =
  | "anglo"
  | "spanish"
  | "french"
  | "german"
  | "italian"
  | "nordic"
  | "japanese"
  | "korean"
  | "chinese"
  | "indian"
  | "arabic"
  | "westafrican"
  | "portuguese"
  | "russian"
  | "dutch";

export interface Country {
  id: string;
  name: string;
  flag: string;
  cities: string[];
  names: NamePool;
  lifeExpectancy: number;
  /** relative salary / price multiplier */
  wealth: number;
  monarchy?: boolean;
  /** income tax rate */
  tax: number;
  /** free university */
  freeUni?: boolean;
  /** universal healthcare */
  freeHealth?: boolean;
}

export const COUNTRIES: Country[] = [
  { id: "us", name: "United States", flag: "🇺🇸", cities: ["New York", "Los Angeles", "Chicago", "Houston", "Miami", "Seattle", "Boston", "Denver", "Atlanta", "Austin"], names: "anglo", lifeExpectancy: 78, wealth: 1, tax: 0.24 },
  { id: "uk", name: "United Kingdom", flag: "🇬🇧", cities: ["London", "Manchester", "Birmingham", "Edinburgh", "Liverpool", "Bristol", "Leeds"], names: "anglo", lifeExpectancy: 81, wealth: 0.85, monarchy: true, tax: 0.25, freeHealth: true },
  { id: "es", name: "Spain", flag: "🇪🇸", cities: ["Madrid", "Barcelona", "Valencia", "Seville", "Bilbao", "Málaga", "Zaragoza"], names: "spanish", lifeExpectancy: 83, wealth: 0.65, monarchy: true, tax: 0.24, freeHealth: true },
  { id: "mx", name: "Mexico", flag: "🇲🇽", cities: ["Mexico City", "Guadalajara", "Monterrey", "Puebla", "Cancún", "Tijuana"], names: "spanish", lifeExpectancy: 75, wealth: 0.35, tax: 0.2 },
  { id: "ar", name: "Argentina", flag: "🇦🇷", cities: ["Buenos Aires", "Córdoba", "Rosario", "Mendoza"], names: "spanish", lifeExpectancy: 77, wealth: 0.35, tax: 0.22, freeUni: true },
  { id: "fr", name: "France", flag: "🇫🇷", cities: ["Paris", "Lyon", "Marseille", "Nice", "Bordeaux", "Toulouse"], names: "french", lifeExpectancy: 82, wealth: 0.8, tax: 0.3, freeHealth: true, freeUni: true },
  { id: "de", name: "Germany", flag: "🇩🇪", cities: ["Berlin", "Munich", "Hamburg", "Cologne", "Frankfurt", "Stuttgart"], names: "german", lifeExpectancy: 81, wealth: 0.9, tax: 0.3, freeHealth: true, freeUni: true },
  { id: "it", name: "Italy", flag: "🇮🇹", cities: ["Rome", "Milan", "Naples", "Turin", "Florence", "Palermo"], names: "italian", lifeExpectancy: 83, wealth: 0.7, tax: 0.3, freeHealth: true },
  { id: "se", name: "Sweden", flag: "🇸🇪", cities: ["Stockholm", "Gothenburg", "Malmö", "Uppsala"], names: "nordic", lifeExpectancy: 83, wealth: 0.95, monarchy: true, tax: 0.32, freeHealth: true, freeUni: true },
  { id: "no", name: "Norway", flag: "🇳🇴", cities: ["Oslo", "Bergen", "Trondheim", "Stavanger"], names: "nordic", lifeExpectancy: 83, wealth: 1.1, monarchy: true, tax: 0.3, freeHealth: true, freeUni: true },
  { id: "nl", name: "Netherlands", flag: "🇳🇱", cities: ["Amsterdam", "Rotterdam", "The Hague", "Utrecht", "Eindhoven"], names: "dutch", lifeExpectancy: 82, wealth: 0.95, monarchy: true, tax: 0.3, freeHealth: true },
  { id: "jp", name: "Japan", flag: "🇯🇵", cities: ["Tokyo", "Osaka", "Kyoto", "Yokohama", "Sapporo", "Fukuoka"], names: "japanese", lifeExpectancy: 85, wealth: 0.8, monarchy: true, tax: 0.23, freeHealth: true },
  { id: "kr", name: "South Korea", flag: "🇰🇷", cities: ["Seoul", "Busan", "Incheon", "Daegu"], names: "korean", lifeExpectancy: 83, wealth: 0.75, tax: 0.22, freeHealth: true },
  { id: "cn", name: "China", flag: "🇨🇳", cities: ["Beijing", "Shanghai", "Shenzhen", "Guangzhou", "Chengdu"], names: "chinese", lifeExpectancy: 78, wealth: 0.4, tax: 0.2 },
  { id: "in", name: "India", flag: "🇮🇳", cities: ["Mumbai", "Delhi", "Bangalore", "Chennai", "Kolkata", "Hyderabad"], names: "indian", lifeExpectancy: 71, wealth: 0.2, tax: 0.18 },
  { id: "sa", name: "Saudi Arabia", flag: "🇸🇦", cities: ["Riyadh", "Jeddah", "Mecca", "Dammam"], names: "arabic", lifeExpectancy: 77, wealth: 0.8, monarchy: true, tax: 0, freeHealth: true },
  { id: "ma", name: "Morocco", flag: "🇲🇦", cities: ["Casablanca", "Marrakesh", "Rabat", "Fez", "Tangier"], names: "arabic", lifeExpectancy: 75, wealth: 0.25, monarchy: true, tax: 0.2 },
  { id: "ng", name: "Nigeria", flag: "🇳🇬", cities: ["Lagos", "Abuja", "Kano", "Ibadan", "Port Harcourt"], names: "westafrican", lifeExpectancy: 62, wealth: 0.15, tax: 0.15 },
  { id: "br", name: "Brazil", flag: "🇧🇷", cities: ["São Paulo", "Rio de Janeiro", "Brasília", "Salvador", "Fortaleza"], names: "portuguese", lifeExpectancy: 76, wealth: 0.35, tax: 0.22, freeHealth: true },
  { id: "pt", name: "Portugal", flag: "🇵🇹", cities: ["Lisbon", "Porto", "Braga", "Coimbra", "Faro"], names: "portuguese", lifeExpectancy: 81, wealth: 0.55, tax: 0.28, freeHealth: true },
  { id: "ru", name: "Russia", flag: "🇷🇺", cities: ["Moscow", "Saint Petersburg", "Kazan", "Novosibirsk"], names: "russian", lifeExpectancy: 72, wealth: 0.35, tax: 0.13 },
  { id: "ca", name: "Canada", flag: "🇨🇦", cities: ["Toronto", "Vancouver", "Montreal", "Calgary", "Ottawa"], names: "anglo", lifeExpectancy: 82, wealth: 0.95, tax: 0.26, freeHealth: true },
  { id: "mc", name: "Monaco", flag: "🇲🇨", cities: ["Monte Carlo", "La Condamine", "Fontvieille"], names: "french", lifeExpectancy: 86, wealth: 1.8, monarchy: true, tax: 0, freeHealth: true },
  { id: "ch", name: "Switzerland", flag: "🇨🇭", cities: ["Zurich", "Geneva", "Basel", "Bern", "Lausanne", "Lucerne"], names: "german", lifeExpectancy: 84, wealth: 1.6, tax: 0.15, freeHealth: true },
  { id: "lu", name: "Luxembourg", flag: "🇱🇺", cities: ["Luxembourg City", "Esch-sur-Alzette", "Differdange"], names: "french", lifeExpectancy: 83, wealth: 1.5, monarchy: true, tax: 0.22, freeHealth: true, freeUni: true },
  { id: "ae", name: "United Arab Emirates", flag: "🇦🇪", cities: ["Dubai", "Abu Dhabi", "Sharjah"], names: "arabic", lifeExpectancy: 79, wealth: 1.3, monarchy: true, tax: 0 },
  { id: "sg", name: "Singapore", flag: "🇸🇬", cities: ["Singapore"], names: "chinese", lifeExpectancy: 84, wealth: 1.35, tax: 0.12, freeHealth: true },
  { id: "au", name: "Australia", flag: "🇦🇺", cities: ["Sydney", "Melbourne", "Brisbane", "Perth", "Adelaide"], names: "anglo", lifeExpectancy: 83, wealth: 1, tax: 0.27, freeHealth: true },
];

export const countryById = (id: string): Country => COUNTRIES.find((c) => c.id === id) ?? COUNTRIES[0];

type Pool = { male: string[]; female: string[]; last: string[] };

export const NAMES: Record<NamePool, Pool> = {
  anglo: {
    male: ["James", "Liam", "Noah", "Oliver", "Ethan", "Mason", "Lucas", "Jack", "Henry", "Owen", "Wyatt", "Caleb", "Logan", "Ryan", "Nathan", "Dylan", "Connor", "Tyler", "Evan", "Miles", "Leo", "Theo", "Finn", "Grant", "Jasper"],
    female: ["Olivia", "Emma", "Ava", "Sophia", "Mia", "Harper", "Ella", "Grace", "Chloe", "Lily", "Zoe", "Nora", "Hazel", "Ruby", "Ivy", "Claire", "Maya", "Quinn", "Paige", "Sadie", "Willow", "Riley", "Hannah", "Abby", "Jade"],
    last: ["Smith", "Johnson", "Brown", "Taylor", "Miller", "Wilson", "Moore", "Clark", "Hall", "Walker", "Young", "King", "Wright", "Green", "Baker", "Carter", "Turner", "Parker", "Collins", "Reed", "Brooks", "Hayes", "Price", "Bennett", "Fletcher", "Hughes", "Doyle", "Murphy"],
  },
  spanish: {
    male: ["Hugo", "Mateo", "Martín", "Lucas", "Leo", "Daniel", "Alejandro", "Pablo", "Manuel", "Álvaro", "Javier", "Diego", "Sergio", "Adrián", "Marcos", "Iker", "Carlos", "Andrés", "Rubén", "Gonzalo"],
    female: ["Lucía", "Sofía", "Martina", "María", "Julia", "Paula", "Valeria", "Emma", "Daniela", "Carla", "Alba", "Noa", "Sara", "Carmen", "Elena", "Claudia", "Irene", "Marta", "Laura", "Ana"],
    last: ["García", "Rodríguez", "González", "Fernández", "López", "Martínez", "Sánchez", "Pérez", "Gómez", "Martín", "Jiménez", "Ruiz", "Hernández", "Díaz", "Moreno", "Muñoz", "Álvarez", "Romero", "Navarro", "Torres", "Vega", "Castro", "Ortega"],
  },
  french: {
    male: ["Gabriel", "Louis", "Raphaël", "Jules", "Arthur", "Adam", "Hugo", "Lucas", "Nathan", "Théo", "Paul", "Victor", "Antoine", "Baptiste", "Clément"],
    female: ["Jade", "Louise", "Emma", "Alice", "Ambre", "Lina", "Rose", "Chloé", "Léa", "Manon", "Camille", "Inès", "Juliette", "Margaux", "Élise"],
    last: ["Martin", "Bernard", "Dubois", "Thomas", "Robert", "Richard", "Petit", "Durand", "Leroy", "Moreau", "Simon", "Laurent", "Lefebvre", "Michel", "Fontaine", "Rousseau"],
  },
  german: {
    male: ["Noah", "Ben", "Paul", "Leon", "Finn", "Elias", "Felix", "Jonas", "Lukas", "Maximilian", "Moritz", "Tim", "Jan", "Niklas", "Tobias"],
    female: ["Emilia", "Hannah", "Mia", "Lea", "Lina", "Marie", "Lena", "Clara", "Anna", "Johanna", "Leonie", "Laura", "Sophie", "Greta", "Frieda"],
    last: ["Müller", "Schmidt", "Schneider", "Fischer", "Weber", "Meyer", "Wagner", "Becker", "Schulz", "Hoffmann", "Koch", "Richter", "Klein", "Wolf", "Neumann", "Braun"],
  },
  italian: {
    male: ["Leonardo", "Francesco", "Alessandro", "Lorenzo", "Mattia", "Tommaso", "Gabriele", "Andrea", "Riccardo", "Matteo", "Giuseppe", "Marco", "Luca", "Davide", "Simone"],
    female: ["Sofia", "Aurora", "Giulia", "Ginevra", "Alice", "Beatrice", "Emma", "Giorgia", "Vittoria", "Chiara", "Francesca", "Martina", "Elena", "Sara", "Bianca"],
    last: ["Rossi", "Russo", "Ferrari", "Esposito", "Bianchi", "Romano", "Colombo", "Ricci", "Marino", "Greco", "Bruno", "Gallo", "Conti", "De Luca", "Costa", "Mancini"],
  },
  nordic: {
    male: ["William", "Oscar", "Lucas", "Elias", "Hugo", "Axel", "Erik", "Olle", "Nils", "Lars", "Magnus", "Henrik", "Sander", "Emil", "Isak"],
    female: ["Alice", "Maja", "Elsa", "Astrid", "Wilma", "Freja", "Saga", "Ebba", "Ingrid", "Sigrid", "Nora", "Ida", "Linnea", "Tuva", "Agnes"],
    last: ["Andersson", "Johansson", "Karlsson", "Nilsson", "Eriksson", "Larsson", "Olsen", "Hansen", "Berg", "Lund", "Dahl", "Holm", "Strand", "Lindqvist", "Nyström"],
  },
  dutch: {
    male: ["Daan", "Sem", "Lucas", "Levi", "Finn", "Milan", "Bram", "Thijs", "Jesse", "Ruben", "Lars", "Sven", "Jasper", "Koen", "Niels"],
    female: ["Emma", "Julia", "Tess", "Sophie", "Zoë", "Sara", "Anna", "Fenna", "Lotte", "Noor", "Isa", "Femke", "Sanne", "Lieke", "Roos"],
    last: ["de Jong", "Jansen", "de Vries", "van den Berg", "van Dijk", "Bakker", "Janssen", "Visser", "Smit", "Meijer", "de Boer", "Mulder", "Bos", "Vos", "Peters"],
  },
  japanese: {
    male: ["Haruto", "Sota", "Yuto", "Riku", "Ren", "Kaito", "Hinata", "Daiki", "Kenji", "Takumi", "Yuki", "Sho", "Ryo", "Kota", "Itsuki"],
    female: ["Yui", "Hina", "Aoi", "Sakura", "Mei", "Rin", "Yuna", "Mio", "Hana", "Saki", "Aiko", "Nana", "Emi", "Koharu", "Riko"],
    last: ["Sato", "Suzuki", "Takahashi", "Tanaka", "Watanabe", "Ito", "Yamamoto", "Nakamura", "Kobayashi", "Kato", "Yoshida", "Yamada", "Sasaki", "Matsumoto", "Inoue"],
  },
  korean: {
    male: ["Min-jun", "Seo-jun", "Do-yun", "Ji-ho", "Ha-jun", "Joon-woo", "Hyun-woo", "Ji-hoon", "Tae-yang", "Sung-min"],
    female: ["Seo-yeon", "Ji-woo", "Ha-eun", "Seo-yun", "Min-seo", "Ji-yoo", "Soo-ah", "Ye-jin", "Da-eun", "Yu-na"],
    last: ["Kim", "Lee", "Park", "Choi", "Jung", "Kang", "Cho", "Yoon", "Jang", "Lim", "Han", "Shin"],
  },
  chinese: {
    male: ["Wei", "Hao", "Jun", "Yi", "Ming", "Lei", "Jian", "Tao", "Chen", "Bo", "Zhi", "Kai", "Long", "Feng", "Yu"],
    female: ["Mei", "Li", "Xiu", "Ying", "Lan", "Hui", "Fang", "Jing", "Na", "Yan", "Xin", "Lin", "Qing", "Ting", "Yue"],
    last: ["Wang", "Li", "Zhang", "Liu", "Chen", "Yang", "Huang", "Zhao", "Wu", "Zhou", "Xu", "Sun", "Ma", "Zhu", "Hu"],
  },
  indian: {
    male: ["Aarav", "Vihaan", "Arjun", "Reyansh", "Aditya", "Sai", "Krishna", "Ishaan", "Rohan", "Kabir", "Dev", "Rahul", "Vikram", "Aryan", "Nikhil"],
    female: ["Aadhya", "Ananya", "Diya", "Saanvi", "Pari", "Anika", "Kavya", "Isha", "Priya", "Riya", "Meera", "Neha", "Tara", "Zara", "Pooja"],
    last: ["Sharma", "Verma", "Gupta", "Patel", "Singh", "Kumar", "Reddy", "Iyer", "Nair", "Mehta", "Joshi", "Rao", "Kapoor", "Malhotra", "Chopra"],
  },
  arabic: {
    male: ["Mohammed", "Ahmed", "Omar", "Ali", "Youssef", "Khalid", "Hamza", "Ibrahim", "Karim", "Tariq", "Faisal", "Zayd", "Amir", "Samir", "Nasser"],
    female: ["Fatima", "Aisha", "Mariam", "Layla", "Nour", "Sara", "Hana", "Yasmin", "Amira", "Salma", "Rania", "Leila", "Dina", "Zainab", "Noor"],
    last: ["Al-Sayed", "Haddad", "Mansour", "Khalil", "Nasser", "Hassan", "Rahman", "Farouk", "Aziz", "Saleh", "Bakr", "Hamdan", "Qureshi", "Amrani", "Bennani"],
  },
  westafrican: {
    male: ["Chinedu", "Emeka", "Tunde", "Femi", "Kelechi", "Oluwaseun", "Ikenna", "Musa", "Babajide", "Kwame", "Kofi", "Segun", "Obinna", "Uche", "Dayo"],
    female: ["Ngozi", "Adaeze", "Chiamaka", "Funmilayo", "Amara", "Zainab", "Folake", "Ifeoma", "Temi", "Aisha", "Yewande", "Nneka", "Kemi", "Bisi", "Ama"],
    last: ["Okafor", "Adeyemi", "Okonkwo", "Balogun", "Eze", "Nwosu", "Ibrahim", "Bello", "Adebayo", "Olawale", "Chukwu", "Mensah", "Obi", "Afolabi", "Danjuma"],
  },
  portuguese: {
    male: ["Miguel", "Arthur", "Gael", "Heitor", "Davi", "Gabriel", "Rafael", "Bernardo", "Thiago", "João", "Pedro", "Tiago", "Rodrigo", "Bruno", "Gustavo"],
    female: ["Helena", "Alice", "Laura", "Maria", "Valentina", "Beatriz", "Mariana", "Ana", "Inês", "Leonor", "Camila", "Larissa", "Bianca", "Clara", "Gabriela"],
    last: ["Silva", "Santos", "Oliveira", "Souza", "Pereira", "Costa", "Ferreira", "Almeida", "Carvalho", "Gomes", "Ribeiro", "Martins", "Rocha", "Lima", "Araújo"],
  },
  russian: {
    male: ["Alexander", "Dmitri", "Ivan", "Mikhail", "Nikolai", "Sergei", "Andrei", "Pavel", "Yuri", "Artem", "Maxim", "Kirill", "Oleg", "Viktor", "Egor"],
    female: ["Anastasia", "Maria", "Sofia", "Anna", "Daria", "Polina", "Ekaterina", "Olga", "Natalia", "Irina", "Alina", "Svetlana", "Yulia", "Ksenia", "Vera"],
    last: ["Ivanov", "Smirnov", "Kuznetsov", "Popov", "Volkov", "Sokolov", "Lebedev", "Kozlov", "Novikov", "Morozov", "Petrov", "Orlov", "Pavlov", "Fedorov", "Belov"],
  },
};

/** Russian-style surnames get a feminine ending */
export function surnameFor(pool: NamePool, last: string, gender: "male" | "female"): string {
  if (pool === "russian" && gender === "female" && /(ov|ev|in)$/.test(last)) return last + "a";
  return last;
}

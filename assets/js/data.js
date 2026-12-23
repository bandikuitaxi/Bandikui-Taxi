window.BC_DATA = {
  brand: "Bandikui Taxi",
  founder: "Nirmal Sharma",
  domain: "https://bandikuitaxi.github.io/Bandikui-Taxi",
  phoneDisplay: "+91 80940 06019",
  phoneRaw: "8094006019",
  whatsapp: "918094006019",
  email: "nkspandit063@gmail.com",
  address: "Near Railway Station & Taxi Stand, Bandikui, Dausa, Rajasthan 303313",
  mapsUrl: "https://maps.app.goo.gl/t37sC3Nw535McnMA7",

  pickups: [
    { name: "Bandikui Railway Station (Exit Gate, Platform 1)", tag: "Recommended • Low Traffic", alias: "exit gate platform 1 railway station" },
    { name: "Bandikui Railway Station (Main Gate)", tag: "Main Station", alias: "main gate station" },
    { name: "Bandikui Taxi Stand", tag: "City Center", alias: "taxi stand" },
    { name: "Agra Phatak, Bandikui", tag: "Crossing", alias: "agra phatak" },
    { name: "Bandikui Bus Stand", tag: "Bus Stand", alias: "bus stand" },
    { name: "Baswa Road, Bandikui", tag: "Highway Link", alias: "baswa road" },
    { name: "Sikandra Road, Bandikui", tag: "NH-21 Link", alias: "sikandra road" },
    { name: "Railway Colony, Bandikui", tag: "Residential", alias: "railway colony" },
    { name: "Court Road / Collectorate, Bandikui", tag: "Town Area", alias: "court road" }
  ],

  fleet: [
    {
      id: "other",
      name: "Maruti Eeco / Van (7–8 Seater)",
      shortName: "Maruti Eeco / Van",
      maxPax: 8,
      seats: "7–8 Guests",
      luggage: "3–4 Bags",
      nonAcRate: 10,
      acRate: 12,
      minFare: 300,
      img: "assets/img/fleet-eeco.jpg",
      bestFor: "Most popular 7–8 seater Maruti Eeco & Van rides for Balaji darshan, family trips & station pickups."
    },
    {
      id: "hatchback",
      name: "Hatchback (Swift / WagonR)",
      shortName: "Hatchback",
      maxPax: 4,
      seats: "Up to 4 Guests",
      luggage: "2 Bags",
      nonAcRate: 11,
      acRate: 12,
      minFare: 300,
      img: "assets/img/fleet-hatchback.jpg",
      bestFor: "Quick station drops, solo riders & nearby temple visits."
    },
    {
      id: "sedan",
      name: "Comfort Sedan (Dzire / Amaze)",
      shortName: "Sedan",
      maxPax: 4,
      seats: "Up to 4 Guests",
      luggage: "3 Large Bags",
      nonAcRate: 12,
      acRate: 14,
      minFare: 400,
      img: "assets/img/fleet-sedan.jpg",
      bestFor: "Jaipur / Delhi airport transfers & comfortable family highway rides."
    },
    {
      id: "suv",
      name: "Family SUV (Ertiga / Innova)",
      shortName: "SUV (6-7 Seater)",
      maxPax: 7,
      seats: "5–7 Guests",
      luggage: "5 Bags",
      nonAcRate: 15,
      acRate: 17,
      minFare: 600,
      img: "assets/img/fleet-suv.jpg",
      bestFor: "Family pilgrimages, group heritage tours & multi-day outstation trips."
    },
    {
      id: "tempo",
      name: "Tempo Traveller (12-17 Seater)",
      shortName: "Tempo Traveller",
      maxPax: 17,
      seats: "8–17 Guests",
      luggage: "12+ Bags",
      nonAcRate: 21,
      acRate: 24,
      minFare: 1500,
      img: "assets/img/fleet-tempo.jpg",
      bestFor: "Large family yatras, wedding guest shuttles & group tours."
    }
  ],

  packages: [
    {
      id: 1,
      name: "Balaji Darshan",
      route: "Bandikui → Mehndipur Balaji → Bandikui",
      km: 70,
      hours: "3–4 hrs",
      popular: true
    },
    {
      id: 2,
      name: "Heritage Circuit",
      route: "Bandikui → Abhaneri → Mehndipur Balaji → Bandikui",
      km: 85,
      hours: "5–6 hrs",
      popular: true
    },
    {
      id: 3,
      name: "Abhaneri Day Trip",
      route: "Bandikui → Abhaneri → Bhandarej → Bandikui",
      km: 65,
      hours: "3–4 hrs",
      popular: false
    },
    {
      id: 4,
      name: "Bhangarh & Sariska",
      route: "Bandikui → Bhangarh → Sariska → Bandikui",
      km: 150,
      hours: "6–7 hrs",
      popular: false
    }
  ],

  destinations: [
    {
      id: "mehndipur-balaji",
      name: "Mehndipur Balaji Temple",
      km: 35,
      duration: "45 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Top Devotee Route",
      mapQuery: "Mehndipur Balaji Temple, Rajasthan",
      desc: "Direct pickup from Bandikui Junction to Mehndipur Balaji Temple with patient return waiting."
    },
    {
      id: "abhaneri",
      name: "Abhaneri Chand Baori & Harshat Mata",
      km: 7,
      duration: "15 mins",
      category: "heritage",
      tag: "Heritage",
      highlight: "Closest Landmark",
      mapQuery: "Chand Baori Step Well Abhaneri, Rajasthan",
      desc: "Iconic 1,000-year-old stepwell and Harshat Mata Temple—just 7 km from Bandikui Junction."
    },
    {
      id: "bhangarh",
      name: "Bhangarh Fort",
      km: 34,
      duration: "50 mins",
      category: "heritage",
      tag: "Heritage",
      highlight: "Historic Fort",
      mapQuery: "Bhangarh Fort, Alwar, Rajasthan",
      desc: "17th-century heritage fort in the Aravalli hills—just 34 km by road from Bandikui."
    },
    {
      id: "dausa",
      name: "Dausa City & District HQ",
      km: 35,
      duration: "40 mins",
      category: "city",
      tag: "Local & City",
      highlight: "Express Link",
      mapQuery: "Dausa, Rajasthan",
      desc: "Quick rides for court visits, hospitals, exams, and Delhi-Mumbai Expressway access."
    },
    {
      id: "narayani-mata",
      name: "Narayani Mata Temple (Alwar)",
      km: 30,
      duration: "45 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Aravalli Valley",
      mapQuery: "Narayani Mata Temple, Rajgarh, Rajasthan",
      desc: "Peaceful 30 km valley temple route near Rajgarh/Sariska with experienced local hill-road drivers."
    },
    {
      id: "sariska",
      name: "Sariska Tiger Reserve & Pandupol",
      km: 62,
      duration: "1 hr 25 mins",
      category: "wildlife",
      tag: "Wildlife",
      highlight: "Safari Gate Pickup",
      mapQuery: "Sariska Tiger Reserve, Rajasthan",
      desc: "Early-morning safari gate transfers and Pandupol Hanuman Temple darshan cabs from Bandikui."
    },
    {
      id: "jaipur-airport",
      name: "Jaipur City & Airport (JAI)",
      km: 90,
      duration: "1 hr 20 mins",
      category: "city",
      tag: "Airport & City",
      highlight: "On-Time Flight Drops",
      mapQuery: "Jaipur International Airport, Rajasthan",
      desc: "24/7 expressway & NH-21 drops to Jaipur Airport, Sindhi Camp, SMS Hospital & Pink City."
    },
    {
      id: "ranthambore",
      name: "Ranthambore National Park",
      km: 142,
      duration: "2 hrs 30 mins",
      category: "wildlife",
      tag: "Wildlife",
      highlight: "Jungle Safari",
      mapQuery: "Ranthambore National Park, Sawai Madhopur, Rajasthan",
      desc: "Direct cab transfers from Bandikui to Sawai Madhopur / Ranthambore zone resorts."
    },
    {
      id: "agra",
      name: "Agra Taj Mahal & Fatehpur Sikri",
      km: 155,
      duration: "2 hrs 45 mins",
      category: "heritage",
      tag: "Outstation",
      highlight: "Same-Day Taj Tour",
      mapQuery: "Taj Mahal, Agra, Uttar Pradesh",
      desc: "Clean AC sedans and SUVs for Agra sightseeing, Taj Mahal visits & smooth evening return."
    },
    {
      id: "khatu-shyam",
      name: "Khatu Shyam Ji Temple",
      km: 162,
      duration: "3 hrs",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Shyam Darshan",
      mapQuery: "Khatu Shyam Ji Temple, Rajasthan",
      desc: "Comfortable family Eeco, AC Sedans & Ertiga SUVs with optional Salasar Balaji combo route."
    },
    {
      id: "delhi",
      name: "Delhi NCR & IGI Airport (DEL)",
      km: 218,
      duration: "3 hrs 30 mins",
      category: "city",
      tag: "Outstation / Airport",
      highlight: "Expressway Direct",
      mapQuery: "Indira Gandhi International Airport, New Delhi",
      desc: "Fast rides via Delhi-Mumbai Expressway straight to Terminal 1/2/3, Gurugram or Noida."
    },
    {
      id: "ajmer-pushkar",
      name: "Ajmer Sharif & Pushkar",
      km: 225,
      duration: "4 hrs 15 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "Sacred Circuit",
      mapQuery: "Ajmer Sharif Dargah, Rajasthan",
      desc: "Multi-day and same-day family cabs to Ajmer Dargah, Ana Sagar & Pushkar Brahma Temple."
    },
    {
      id: "salasar-balaji",
      name: "Salasar Balaji Temple",
      km: 234,
      duration: "4 hrs 30 mins",
      category: "temple",
      tag: "Pilgrimage",
      highlight: "2-Temple Yatra",
      mapQuery: "Salasar Balaji Temple, Rajasthan",
      desc: "Same-day or 2-day pilgrimage packages combining Khatu Shyam Ji and Salasar Balaji."
    }
  ],

  guides: []
};

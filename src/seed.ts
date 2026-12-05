// Initial Never Have I Ever Sinned content. Loaded into the Content database once, on first start.
// After that, everything is managed in the admin dashboard (/admin).
// Statements are stored WITHOUT the "Never have I ever" opener; the app adds it.

export interface SeedDeck {
  slug: string;
  name: string;
  description: string;
  art: string;
  color: string;
  statements: string[];
}

export const SEED_DECKS: SeedDeck[] = [
  {
    slug: "warm-up",
    name: "Sinner's Warm-Up",
    description: "The easy start: small sins, big confessions. Perfect for the first game of the night.",
    art: "crown",
    color: "cyan",
    statements: [
      "pretended to know a song just to fit in",
      "stalked an ex's new partner on Instagram",
      "lied about my age",
      "said \"I'm five minutes away\" while still in the shower",
      "re-gifted a present",
      "faked being sick to skip work",
      "eaten food off someone else's plate without asking",
      "laughed at a joke I didn't get",
      "pretended my phone was dying to end a call",
      "read someone's messages over their shoulder",
      "blamed a fart on someone else",
      "googled myself",
      "cried at a TV commercial",
      "ghosted a group chat for a whole week",
      "used a fake name at a coffee shop",
      "secretly unfollowed a friend",
      "lied in a job interview",
      "taken a selfie in a gym mirror without working out",
      "snooped through a friend's bathroom cabinet",
      "said \"let's catch up soon\" and never meant it",
      "slept in my clothes from the night before",
      "pretended to be busy to avoid plans I said yes to",
      "danced alone in my room like it was a festival",
      "sent a voice message longer than five minutes",
      "practised an argument in the shower",
      "lied about having read a book",
      "eaten breakfast at 4 PM",
      "worn the same outfit three days in a row",
      "stolen a glass from a bar",
      "fallen asleep in public transport and missed my stop",
    ],
  },
  {
    slug: "berlin-nights",
    name: "Berlin Nights",
    description: "Bouncers, darkrooms, Späti at 6 AM and Sunday mornings that last until Monday.",
    art: "discoball",
    color: "violet",
    statements: [
      "been rejected at the Berghain door",
      "partied from Friday night until Monday morning",
      "lost my jacket at the cloakroom and never got it back",
      "taken a sneaky photo inside a club with a no-photo policy",
      "gone to work straight from the club",
      "made out with a stranger on the dancefloor",
      "cried in a club toilet",
      "faked a German accent to get into a club",
      "slept on a sofa at an afterhours",
      "bought a Club Mate just because everyone else did",
      "danced on a speaker",
      "asked a DJ for a song request at a techno party",
      "lost my friends in a club and found them six hours later",
      "taken the last U-Bahn home and ended up somewhere else",
      "had breakfast at a Späti",
      "lied to a bouncer about how many we are",
      "worn sunglasses inside a club",
      "been to a party in someone's kitchen that ended up on the roof",
      "gone home with a stranger's phone number written on my arm",
      "skipped the queue by pretending to know the DJ",
      "shared a cab with strangers at 7 AM",
      "missed my own birthday party because I was still at another party",
      "fallen asleep in a chill-out room",
      "been kicked out of a club",
      "partied at an open air in a park until the police came",
      "spent more on drinks than on rent in one month",
      "taken a selfie with a DJ I didn't actually know",
      "gone out \"for one drink\" and come back the next day",
      "said \"this is my song\" to a track I'd never heard",
      "used the club toilet for something other than peeing",
    ],
  },
  {
    slug: "dating-disasters",
    name: "Dating Disasters",
    description: "Swipes, situationships and the texts you should never have sent. 18+.",
    art: "lips",
    color: "red",
    statements: [
      "ghosted someone after a great date",
      "sent a risky text to the wrong person",
      "dated two people at the same time",
      "kissed someone in this room",
      "had a crush on a friend's partner",
      "gone on a date only for the free dinner",
      "used a dating app while in a relationship",
      "lied about my height or age on a dating profile",
      "drunk-texted an ex",
      "slept with an ex after the breakup",
      "faked an emergency call to escape a date",
      "had a situationship that lasted longer than a real relationship",
      "had a holiday fling",
      "fallen for someone I met at a festival",
      "been dumped by text",
      "dumped someone by text",
      "kissed someone whose name I didn't know",
      "hooked up with a coworker",
      "stalked a date online before meeting them",
      "had a crush on my friend's sibling",
      "been on a date with two people from the same friend group",
      "used the same pickup line on more than one person",
      "had a one-night stand",
      "slid into a celebrity's DMs",
      "pretended to like a hobby to impress a date",
      "said \"I love you\" first and regretted it",
      "gone back to someone after swearing I never would",
      "kissed someone to make someone else jealous",
      "been caught checking out someone else on a date",
      "matched with someone I already knew from real life",
    ],
  },
  {
    slug: "guilty-pleasures",
    name: "Guilty Pleasures",
    description: "Trash TV, cheesy pop and everything you'd never admit to loving.",
    art: "donut",
    color: "sunset",
    statements: [
      "binge-watched a whole reality dating show in one weekend",
      "secretly loved a Schlager song",
      "cried at a romcom",
      "had a celebrity crush that lasted longer than a relationship",
      "eaten a whole pizza by myself",
      "sung a power ballad at full volume in the car",
      "watched a full season of something just for one hot actor",
      "written fan fiction",
      "ordered fast food twice in one day",
      "made a TikTok dance in private",
      "kept a book open on the coffee table just to look smart",
      "rated people on Love Island like a judge",
      "listened to the same song on repeat for over an hour",
      "screamed at a reality TV show",
      "bought something from a late-night TV ad",
      "voted in a TV talent show",
      "learned a full dance routine from a music video",
      "eaten cereal for dinner",
      "pretended to hate a song I secretly love",
      "stayed up all night reading celebrity gossip",
      "had a full conversation with my pet",
      "followed a reality star's whole family on Instagram",
      "watched a cooking show while eating instant noodles",
      "owned a poster of a boyband",
      "sung karaoke without being drunk",
      "spent more than an hour editing one photo",
      "rewatched an episode of a show just for one scene",
      "bought a glitter outfit I wore only once",
      "eaten dessert before dinner",
      "gone to a concert alone",
    ],
  },
  {
    slug: "extra-spicy",
    name: "Extra Spicy",
    description: "For when the night gets hot. Explicit, 18+ and absolutely no judging.",
    art: "fire",
    color: "pink",
    statements: [
      "had sex in a club",
      "sent a nude",
      "had a threesome",
      "been to a fetish party",
      "had sex in public",
      "used a sex toy with a partner",
      "role-played in bed",
      "been caught having sex",
      "had a friends-with-benefits arrangement",
      "had sex on a first date",
      "joined the Mile High Club",
      "been to a darkroom",
      "worn latex or leather to a party",
      "kissed more than one person in one night",
      "had sex with someone whose name I never learned",
      "faked an orgasm",
      "had a sexy dream about someone in this room",
      "watched porn with a partner",
      "skinny-dipped",
      "made a sex tape",
      "been handcuffed for fun",
      "had sex outdoors",
      "hooked up in a bathroom",
      "hooked up with two people from this room",
      "had a sexy photo shoot",
      "flirted my way out of a fine",
      "sexted during work",
      "been to a sex-positive party",
      "said someone else's name in bed",
      "woken up next to someone and had no idea how I got there",
    ],
  },
];

export interface Settings {
  scoring: {
    pointsPerSin: number;
    loneSinnerBonus: number;
  };
  timers: {
    introSeconds: number;
    answerSeconds: number;
    revealSeconds: number;
    resultsSeconds: number;
    buddySeconds: number;
  };
  game: {
    rounds: number;
    statementsPerRound: number;
    minPlayers: number;
    maxPlayers: number;
  };
}

export const DEFAULT_SETTINGS: Settings = {
  scoring: { pointsPerSin: 1, loneSinnerBonus: 1 },
  timers: { introSeconds: 5, answerSeconds: 20, revealSeconds: 7, resultsSeconds: 10, buddySeconds: 30 },
  game: { rounds: 3, statementsPerRound: 6, minPlayers: 2, maxPlayers: 12 },
};

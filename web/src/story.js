// Everything the player reads, and where the clues are. Positions are 1280x720, y down.
export const DIALOGUE = [
  ['Investigator', 'Hey, do you live around here?'],
  ['Stranger', 'Yeah. How can I help you?'],
  ['Investigator', 'Do you know anything about what happened to this house?'],
  ['Stranger', 'Why do you ask? Are you related to the owner?'],
  ['Investigator', 'Umm… (I should go with the flow.) Yeah, I’m his nephew. I live abroad, and we weren’t in touch for a long time. When I tried to call them, no one answered. The phone just rang on.'],
  ['Stranger', 'They died a few months ago. At least, that’s what we think. They went missing, and we couldn’t find them anywhere.'],
  ['Stranger', 'Just before that, they had adopted a girl from the orphanage. No one lives in there now… but some nights, people still see the girl walking on the balcony.', 'girl'],
  ['Stranger', 'We broke down the door to check if she was real. We found nothing. Only the house, torn apart, and sounds I don’t want to describe. So we called a priest to seal it.'],
  ['Investigator', 'Oh, I see. Thanks for the information…'],
  ['Stranger', 'Who are you, really? You don’t seem related to them.'],
  ['Investigator', 'You do have a keen eye. No, I’m not family. I’m an investigator. I solve the mysteries nobody else could, and I’ve heard a lot about this house.'],
  ['Stranger', 'What? Are you out of your mind? Even the priest was afraid to go in. He said there’s something evil in that house. Do you want to get yourself killed?'],
  ['Investigator', 'Haha. I don’t believe in ghosts, or in your ghost story. I’ll find out why they disappeared… or why you killed them. Let me guess: it was the money, right? And a haunted house keeps everyone from looking.'],
  ['Stranger', 'What? What are you saying? I don’t want to talk to you anymore. Do as you wish. I don’t care.'],
  ['Investigator', 'Then go. And don’t you dare interrupt me while I investigate. (Now, do I…?)'],
];

export const NOTES = {
  july: { kind: 'paper', date: '22 July, 1999', text: [
    'It might be our destiny that we’re unable to have a child. I guess it is time to let Lily know that we should quit trying, and look in the orphanages.',
    'Hope we’ll find someone there. Someone who will keep Lily busy, make her laugh, complete our little family.'] },
  august: { kind: 'paper', date: '19 August, 1999', text: [
    'Her name is Lilith. Really… not only their names, but their characters are almost the same. Lily and Lilith are having a great time together.',
    'Lilith is very beautiful, and shy. She listens to her mother and loves us both. She respects us, and loves to read.',
    'But she has some weird books on her shelf that she doesn’t want us to see. Maybe her real mother gave her those…'] },
  portrait: { kind: 'portrait', image: 'portrait', alt: 'A framed family photograph: a man, a woman and a girl.' },
  sept15: { kind: 'paper', date: '15 Sept., 1999', text: [
    'This is the first time I’ve scolded her. I’ve scolded our only daughter. But she has been acting strange recently.',
    'She walks through the whole house at night. Cutting her hands, chanting in a language that isn’t human, drawing weird signs in blood in her diary, and in salt on the floor…'] },
  sept18: { kind: 'paper', date: '18 Sept., 1999', text: [
    'This is getting out of hand…', 'I can’t keep up with this anymore…', 'There’s something wrong with her…', 'Something evil…'] },
  bloodnote: { kind: 'image', image: 'bloodnote', alt: 'A blood-stained page: “She is going to kill us…”' },
  diary: { kind: 'diary', alt: 'Lilith’s diary: two red doors, each marked with three strange inscriptions, surrounded by occult signs.' },
  threat: { kind: 'torn', text: [
    'I’ll kill your foster parents like your previous ones…',
    'You made a great mistake by summoning me to end your loneliness, when there was no one to look after you.',
    'But you forget about me every time you get a new family. This time I’ll kill you all… No more mercy on you…'] },
  key: { kind: 'key', image: 'key', alt: 'An old brass key.', caption: 'The balcony key' },
};

const DOORS = [
  ['left-top', 416, 236, 148, '$#(np%tvw'], ['left-mid', 416, 356, 32, '#(%0pz'], ['left-low', 416, 441, 78, '#%#_95'],
  ['right-top', 922, 234, 148, '<h+j^w|i?/'], ['right-mid', 922, 354, 32, '%+809='], ['right-low', 922, 437, 78, '$(6tzv'],
];

// `after` lists the clues that must be read before this one appears.
// `event` is announced the first time the clue is put down.
export const SCENES = {
  door: { title: 'The House', next: 'living', exit: 'Go inside' },
  living: { title: 'Living room', next: 'bath', exit: 'Next room', hotspots: [
    { id: 'july', x: 390, y: 459, w: 100, h: 60 },
    { id: 'august', x: 842, y: 358, w: 90, h: 60 },
    { id: 'portrait', x: 285, y: 130, w: 70, h: 90, event: 'glimpse' }] },
  bath: { title: 'Bathroom', next: 'bedroom', exit: 'Next room', hotspots: [
    { id: 'sept15', x: 146, y: 320, w: 120, h: 60, event: 'blood' },
    { id: 'sept18', x: 1151, y: 69, w: 90, h: 90, after: ['sept15'], event: 'help' },
    { id: 'bloodnote', x: 967, y: 476, w: 90, h: 60, after: ['sept15', 'sept18'] }] },
  bedroom: { title: 'Bedroom', next: 'balcony', exit: 'Unlock the balcony', hotspots: [
    { id: 'threat', x: 317, y: 317, w: 80, h: 60 },
    { id: 'diary', x: 664, y: 222, w: 90, h: 60, event: 'glimpse' },
    { id: 'key', x: 745, y: 648, w: 130, h: 80, after: ['diary', 'threat'] }] },
  balcony: { title: 'Balcony', next: 'scare',
    hotspots: DOORS.map(([id, x, y, h, glyph]) => ({ id, x, y, w: 56, h: Math.max(48, h), symbol: true, glyph })) },
  scare: { next: 'porch' },
  porch: { next: 'ending', exit: 'Walk away' },
  ending: {},
};

export const CREDITS = [
  ['Directed by', 'Junaed Younus Khan', 'Sarah Tabassum'],
  ['Artist', 'Salehin Bin Iqbal'],
  ['Programmers', 'Ahammed Tarik Aziz', 'Salehin Bin Iqbal', 'Syed Mohibul Alam'],
  ['Debugger', 'Ahammed Tarik Aziz'],
  ['Idea generator', 'Syed Mohibul Alam'],
  ['Audio & SFX', 'Ahammed Tarik Aziz', 'Salehin Bin Iqbal'],
  ['Produced by', 'iBoTs'],
];

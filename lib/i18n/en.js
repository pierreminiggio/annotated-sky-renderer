// Every text of the project that is not episode text, in English (the reference: es.js and any later language have the same keys).
// A `{name}` is filled by t(); a test checks that every language has the same keys and the same placeholders.
export default {
  'brand.name': 'Annotated Sky',

  // HUD (uppercase: it is the look of the cockpit)
  'hud.rec': 'REC',
  'hud.altitude': 'ALTITUDE',
  'hud.distanceToDestination': 'DISTANCE TO DESTINATION',
  'hud.unitKm': 'KM',
  'hud.timeLens': 'TIME LENS',
  'hud.photo': 'PHOTO', // the kicker of a photo window that does not set its own
  'hud.zoom': 'ZOOM',
  'hud.irImagerOn': 'IR IMAGER ON',
  'hud.nirImagerOn': '938 NM IMAGER ON',

  // GPS
  'gps.asteroidBelt': 'ASTEROID BELT',
  'gps.earth': 'EARTH', // the default route (Earth to Moon); an episode that names its own route names its own stops
  'gps.moon': 'MOON',
  'gps.equator': 'EQUATOR',
  'gps.north': 'NORTH',
  'gps.south': 'SOUTH',
  'gps.nearSide': 'NEAR SIDE',
  'gps.farSide': 'FAR SIDE',

  // Coordinates: the letters after the latitude and the longitude
  'compass.north': 'N',
  'compass.south': 'S',
  'compass.east': 'E',
  'compass.west': 'W',

  // Numbers
  'number.thousands': ',',
  'number.decimal': '.',

  // The description that goes with the video (metadata.json)
  'metadata.welcome': "Welcome to {brand}'s exploration mission. Our spaceship is travelling from one astronomical object to the next, to discover them and learn what they are.",
  'metadata.stop': 'This stop: {stop}.',
  'metadata.callToAction': 'Where should we go next? Tell us in the comments!',
  'metadata.chapters': 'Chapters',
  'metadata.sources': 'Sources of the facts',
  'metadata.credits': 'Image and data credits',
  'metadata.disclaimer': 'Independent project, not affiliated with NASA, ESA or any space agency. Images and music are processed and synthesized for this video.',
};

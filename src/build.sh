#!/bin/bash
# writes ../index.html from the parts in this folder
cd "$(dirname "$0")" && cat head-part.html engine-part.js arcade-kit-part.js outfits-part.js climb-part.js crossing-part.js runner-part.js cave-part.js part2-art-part.js part2-climb-part.js part2-crossing-part.js part2-runner-part.js part2-cave-part.js part2-kidnap-art-part.js part2-kidnap-scenes-part.js scenes-part.js map-part.js part2-map-part.js cloud-part.js > ../index.html && sed -e '/^\/\*PART2-INCLUDE\*\/$/{r part2-part.js' -e 'd}' app-part.js >> ../index.html && printf '</script>\n</body>\n</html>\n' >> ../index.html
# stamp the new-version check (app-part.js) with this build's hash
H=$(md5sum ../index.html | cut -c1-12) && sed -i "s/const FF_BUILD = \"__FF_BUILD__\"/const FF_BUILD = \"$H\"/" ../index.html

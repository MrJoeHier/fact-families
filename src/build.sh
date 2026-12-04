#!/bin/bash
# writes ../index.html from the parts in this folder
cd "$(dirname "$0")" && cat head-part.html engine-part.js arcade-kit-part.js outfits-part.js climb-part.js crossing-part.js runner-part.js cave-part.js scenes-part.js map-part.js cloud-part.js app-part.js > ../index.html && printf '</script>\n</body>\n</html>\n' >> ../index.html

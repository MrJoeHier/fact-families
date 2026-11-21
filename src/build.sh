#!/bin/bash
cd /workspace/ff-scratch && cat head-part.html engine-part.js climb-part.js app-part.js > /workspace/fact-families/index.html && printf '</script>\n</body>\n</html>\n' >> /workspace/fact-families/index.html

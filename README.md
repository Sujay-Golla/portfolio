# Portfolio

Sujay Golla's site. Built with Astro and three.js. The animations are written by hand in `src/scripts`.

```
npm install
npm run dev       # http://localhost:4321
npm test
npm run build     # writes dist/
```

## The workbench on the home page

`src/scripts/room` holds the 3D room. All sizes are in millimetres, with zero on the table top.

- `index.js` sets up the room, the lights and the camera. `VIEWS` says where the camera stands for each project, and `TINT` picks the color of the strip lights there.
- `machines.js` has everything that moves on the bench: the arm and its Benchy, Koganeee, the clock, the boards, the badges and Snake. `floor.js` has the sumo ring and Bawlie's sand pit, and `parts.js` the small electronic parts that they share. The maglev tile is in `src/scripts/rigs/maglev.js`, because its project page uses it too. The pages for the sumo robot, Bawlie and AR Debugger also borrow their models from here.
- `layout.js` says where the furniture stands, and `set.js` builds everything that never moves from the pieces in `props.js` and `clutter.js`.
- `light.js` puts the precomputed light on the room, `finish.js` adds contact shadows, focus, glow and color grading, and `touch.js` adds print lines.
- `public/room` holds the tools and badges, cut out of photos of the real pegboard. `opensauce-back.webp` and `mini-back.webp` are the signed side of the Open Sauce badge, stored mirrored so they line up with the front. Outlines and holes are in `src/scripts/room/cutouts.json`. `public/room/hero.webp` is a picture of the whole bench. It is on the page at once, and stays until the room is ready to move.

The light on the walls and furniture is worked out ahead of time by Blender's path tracer, so moving furniture means running it again (about 25 minutes on four cores):

```
pip install bpy oidn tbb numpy pillow
npm run build && npx astro preview --port 4700 &
node tools/room/export.mjs            # writes the room to /tmp/room
node tools/room/slim.mjs /tmp/room/room.glb 0.12   # leaves out triangles nobody can see, before the light is laid on them
node tools/room/slim.mjs /tmp/room/occ.glb 0.4
python3 tools/room/bake.py 3072 24    # light on every surface
python3 tools/room/probe.py           # reflections
python3 tools/room/encode.py          # saves the light to public/room/light
node tools/room/cubes.mjs             # works out the reflections for every roughness
node tools/room/pack.mjs /tmp/room/baked.glb /tmp/room/packed.glb
node tools/room/join.mjs /tmp/room/packed.glb public/models/room.glb 0.5   # joins it into about 75 pieces
```

The keyboard, book spines, screens and other printed faces come from `node tools/room/clutter.mjs`, which draws `public/room/clutter.webp`. Run it before the export if you change them.

`tools/room/preview.py` renders one still picture for a quick look. Moving projects don't need any of this: `index.js` lights them live.

The wood, plaster and carpet pictures come from Poly Haven (CC0): oak_wood_planks, walnut_veneer, white_plaster_02 and poly_wool_herringbone. `tools/room/grain.py` sharpens them.

A new project appears in the list under the bench straight away. To put it on the bench, add it to `machines.js` and `VIEWS`, and to `bench` in `src/lib.js`.

The site icon is drawn by `tools/icon.py`. `favicon.ico` and `apple-touch-icon.png` are the same picture for older browsers and for phones.

### How it loads

1. `boot.js` asks for the 3D code and starts the downloads listed in `first.js` beside it. `files.js` hands them over when they are asked for. The build zips every model (`astro.config.mjs`), and pictures with a `later` version start small.
2. `index.js` has the graphics card prepare one of every kind of surface (`samples.js`) while the files are on their way, then `bring`s in the projects. A program takes a weak card a quarter of a second or more, so surfaces share them where they can. After adding a new kind, run `node tools/late.mjs`: it names whatever is prepared too late. `fuse.js` joins their small still parts into a few big ones, which cuts the number of drawing orders per frame. A part that moves by itself needs `userData.live = true`, or it will be joined to its neighbors and stop moving.
3. Everything is compiled in the background for the picture it will be drawn into, and every light and texture slot exists from the start. Adding a light or a texture slot later makes the graphics card recompile every material, which is a visible stall.
4. When the bench is running, the large pictures and light maps download together, and `sharpen` and `refine` swap them in. `slowly` in `pictures.js` hands each one to the graphics card in strips, each when the card is free, because a large picture in one go holds up the page for 40 to 130 ms on a weak laptop.

Until the room can move, an upright phone shows a picture of each project from `public/room/still`, and `stand-in.js` zooms them in as you scroll. After changing the look of the room or a camera position, run `node tools/room/stills.mjs` to take them again.

If a phone runs short of memory, its browser takes the room away. `boot.js` then shows the pictures, starts the page afresh with the least detail, and after the third time in one visit switches to the plain page. A phone that stays under ten pictures a second with the least detail gets the pictures instead of the room for a day; picking Low and then High tries again.

### How it stays fast

- `beat.js` draws about 60 pictures a second on every screen. Without it, a 165 Hz or 240 Hz screen keeps the graphics card at full load for no visible gain. After a minute without input it draws half as many.
- `pace.js` picks one of four levels: first by the name of the graphics card, then by how long the card takes for a picture, where the browser tells. `QUALITY` in `index.js` says what each level draws. The result is remembered in the browser. If even the lowest level is too much, the picture gets up to half as wide and high; the text stays sharp, because it isn't part of the picture.
- `finish.js` works out blur, glow and contact shadows at half size or less, and puts them together in one full-size pass.
- `shine.js` replaces three.js's light and shadow code with a shorter version for exactly the lamps in this room. The two lowest levels also get `LEAN` surfaces, with no bumps and fewer shadow readings.
- `cover.js` blurs what each lamp sees of the moving things, so that the room reads a soft shadow once instead of fourteen times. The lowest levels use it.
- `lighter.js` makes a coarser version of every busy shape for the two lowest levels. Only the project you are looking at is drawn in full.
- Phones never go above level 1. Held upright, they draw only the upper two thirds of the room, because the rest is behind the text (`cut` in `index.js`), and they let go of each picture once the graphics card has it.
- The reflections for every roughness are in `public/room/light/cubes.webp`, made by `tools/room/cubes.mjs`.

Press Shift+P on the home page, or open it with `?numbers` at the end of the address on a phone, to see the numbers: the graphics card, pictures per second, milliseconds per picture for each step, and when each part of the start was done. With `?numbers`, the room also stops for up to a minute and times its parts and every single thing in it, so that a screenshot from a phone tells what is slow there.

### High and low graphics

The switch under the bench, and at the foot of every page, saves the choice in the browser and reloads the page.

- High is the 3D room, and the 3D models on the project pages.
- Low is a plain page: a picture of the bench, then every project on its own piece of pegboard. It has no 3D and nothing moves by itself. The cut-out pictures are in `public/posters/cut`.

Low is also what visitors get when their machine has no graphics card to draw with, or when their browser is set to save data. The script at the top of `src/layouts/Page.astro` decides, before anything is drawn. In the styles, `.simple` on the page means Low, and `.in-3d` and `.in-simple` mark what belongs to only one of the two.

### Models from CAD

`tools/cad` turns the STEP files from the project repositories into the models on the site. Each `.json` there lists the files, relative to the folder that you run it from, and which part belongs to which group.

```
pip install cadquery-ocp trimesh fast-simplification
npm install --no-save @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer
python3 tools/cad/step2glb.py tools/cad/fc.json
node tools/cad/pack.mjs fc.glb public/models/fc.glb 0.06   # allowed error in mm
node tools/cad/pack.mjs clock.glb public/models/hands.glb 0.12 'hand$'   # only these parts; the room needs just the hands
```

`public/models/clock.glb` is the whole clock, for its project page. On the home page its case is part of `room.glb`.

`tools/cad/board.py` draws the flight controller's face from its Gerbers. Its lights sit where D3 and D5 are on the board.

## Put it online

1. Create a GitHub repository and push this folder to `main`. Naming it `sujay-golla.github.io` gives the shortest address, `https://sujay-golla.github.io`.
2. Set the repository's owner and name in `src/site.json`. The admin page saves to the repository named there.
3. In the repository, open Settings, Pages, and set Source to GitHub Actions. Each push to `main` now deploys the site.

GitHub Pages needs a public repository unless you have a paid plan. Vercel, Netlify and Cloudflare Pages also work and can deploy a private one: import the repository, build with `npm run build`, publish `dist`, and set `SITE_URL` to your address.

## How a project page is laid out

The words live in `src/content/projects/<id>.md`. Each `## Heading` there is one part of the page. `src/projects/<id>.astro` places those parts, and the drawings and models around them. If you edit the words, the layout stays. If you add a heading the layout doesn't know, it appears at the end of the page. A project with no file in `src/projects` gets the plain layout, so a new project needs only its Markdown.

Layouts look for a heading by name, such as `s('Staying upright')`. If you rename one in the file, keep the old name in a comment, as in `## New name <!-- Staying upright -->`, or its text moves to the end. The editor on the site does this for you.

Several pictures in a row go through `<Gallery>`, which gives them one height and shows each one whole. Every section of a layout has a `data-s` name. Hidden and added sections refer to it, so don't change one that is in use.

`band` is the color of the light on the page, and `still` is the picture used in the link from the previous project.

## Edit the site in the browser

Open `/admin/` and sign in with a GitHub token. The page has a link that fills in most of the token form: limit it to this repository, with Contents set to Read and write. The admin page is public, but only a token with write access can save anything, because GitHub checks every change. The token stays in the browser tab, or on the computer if you choose to stay signed in, until you sign out.

Pick a page, then click any text or picture on it to change it. Between sections there is a button that adds one from a template: text, text beside a picture, pictures in a row, one large picture, columns, big numbers, steps, a table, code, or a YouTube video. Templates hold only the content, and the styles come from the site, so what you add can't break the layout. Built-in sections can be hidden and shown again. Publish saves everything as one commit, and the site rebuilds after it.

New devlogs, ships and projects start on `/admin/` too. Photos are resized in the browser, which also removes their location data.

How it works: `src/middleware.js` marks every text and picture in the built pages with where it came from, and `src/scripts/edit` turns those marks into editable boxes for whoever is signed in. Words from Markdown go back to the Markdown. Words and pictures that live in a layout, and added or hidden sections, go to `src/edits/<page>.json`, which the build applies over the layout. If you change such a text in the layout later, the edit no longer matches and the layout's new text is used. Templates are drawn by `src/scripts/edit/sections.js`, both in the build and in the editor.

You can also write files by hand:

```
npm run new devlog "Title"
npm run new ship "Title"
npm run new project "Title"
```

New files start with `draft: true`. Remove that line to publish.

## Update a project's progress

Each project is one file in `src/content/projects`. Change its `status:` line, or edit it on the site, and every page that mentions the project follows.

`angles` holds the line shown on each role page. `scene` picks an interactive model from `src/scripts/scenes`. Projects without a scene show `video` or `cover`.

## Pages for different roles

`/robotics/`, `/electrical/`, `/embedded/` and `/software/` show the same work with a different headline, order and emphasis. Send whichever fits the job. Their settings are in `src/lib.js`.

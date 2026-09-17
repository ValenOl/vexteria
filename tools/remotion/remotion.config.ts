import { Config } from '@remotion/cli/config'
import os from 'node:os'
import path from 'node:path'

/* El Chrome que baja Remotion vive en node_modules, o sea en /mnt/c, y leer
   ~220 MB desde el disco de Windows tarda mas que los 25 s que Remotion le da
   para arrancar: el render falla con "Timed out ... trying to connect to the
   browser". Se usa una copia en el disco de Linux (2026-09-17). Si falta:
     mkdir -p ~/.cache/vexter-remotion && cp -r node_modules/.remotion/chrome-headless-shell/linux64/chrome-headless-shell-linux64 ~/.cache/vexter-remotion/ */
Config.setBrowserExecutable(
  path.join(os.homedir(), '.cache/vexter-remotion/chrome-headless-shell-linux64/chrome-headless-shell'),
)

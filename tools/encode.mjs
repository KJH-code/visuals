// 찍은 장면들(00000.jpg, 00001.jpg, …)을 웹용 영상과 대표 그림으로 만든다
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const ffmpeg = a => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...a], { stdio: ['ignore', 'inherit', 'inherit'] });

export function encode(frames, out, { fps, poster }) {
  ffmpeg(['-framerate', String(fps), '-i', path.join(frames, '%05d.jpg'),
    // 필름 입자는 압축이 거의 안 돼서 그대로 두면 한 편이 15MB 를 넘는다. 눌러 주면 1~5MB
    '-vf', 'hqdn3d=7:4.5:14:11,format=yuv420p', '-c:v', 'libx264', '-preset', 'slow', '-crf', '26', '-maxrate', '2200k', '-bufsize', '4400k',
    // 스크롤로 아무 순간이나 바로 찾아갈 수 있게 키 프레임을 촘촘히
    '-x264-params', 'keyint=12:min-keyint=12:scenecut=0:bframes=0:aq-mode=3', '-movflags', '+faststart', '-an', out + '.mp4']);
  ffmpeg(['-i', path.join(frames, String(poster).padStart(5, '0') + '.jpg'), '-q:v', '3', out + '.jpg']);
}

# 症状录音与许可

下列素材随游戏本地加载，不依赖外部音频服务器。没有使用《Plague Inc.》原版录音。

| 游戏文件 | 原始作品与作者 | 许可 | 本项目处理 |
| --- | --- | --- | --- |
| `cough-natural.mp3` | [Cough 2 — ezwa](https://commons.wikimedia.org/wiki/File:Cough_2.ogg)，PDSounds | 作者释入公有领域 | 已有咳嗽短片段，保留 |
| `sneeze-natural.mp3` | [Sneeze — Neo139](https://commons.wikimedia.org/wiki/File:Sneeze.ogg) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 保留完整约 0.39 秒喷嚏；高低通、响度归一化、边缘淡化，转单声道 MP3 |
| `breath-natural.mp3` | [Breathing man — hugh](https://commons.wikimedia.org/wiki/File:Breathing_man.ogg)，PDSounds | 作者释入公有领域 | 取原录音 7.98–9.13 秒的一次呼吸；滤波、轻降噪、响度归一化、边缘淡化，转单声道 MP3 |
| `retch-natural.mp3` | [Man vomiting #3 — Joseph SARDIN / BigSoundBank](https://bigsoundbank.com/man-vomiting-3-s2498.html) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | 取原录音 0.17–1.02 秒的一次干呕；滤波、响度归一化、边缘淡化，转单声道 MP3 |

许可核对日期：2026-12-04。PDSounds 素材的 Commons 页面载有作者释入公有领域的声明。

喷嚏、咳嗽和呕吐采用自然录音；肺炎、呼吸衰竭等采用短呼吸片段组合。皮疹使用合成轻抓挠，消化道使用低沉腹鸣；发热、头痛、贫血等本身无固定声音的症状使用不同节奏的心跳和呼吸氛围。它们是游戏反馈，并非临床录音或诊断依据。所有合成反馈由 `audio.js` 实时生成，没有持续耳鸣或长蜂鸣。

录音下载或解码失败时，仍有相应的合成备用声。连续点击同一症状不会叠加播放，切换症状会淡出上一段；静音或离开页面会停止症状反馈。

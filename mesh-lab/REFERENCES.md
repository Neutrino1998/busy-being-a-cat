# 黑猫的制作参考与取舍

[技术路线](TECHNIQUE.md) · [网格实验室](README.md) · [距离场原型](../motion-lab/README.md)

按制作时遇到的问题整理。论文和访谈帮助理解形体、动作和制作方法。造型比例、节奏、颜色和交互规则以项目自己的吉祥物为准。下面的外部项目和影片都无需随网页分发。

## 形象与建模

| 参考 | 当时要解决的问题 | 在项目里的处理 |
| --- | --- | --- |
| [原始吉祥物](../base/mascot-rig.svg) · [姿态集](../poses/README.md) · [端坐](../motion-lab/references/seated.png)与[站立](../motion-lab/references/standing.png)四视图 | 平面设计从侧面和背面看该有多厚 | 以项目形象为原型，用 ImageGen 扩展并人工选定两张多视图。建模时对照脸宽、耳根、背线、脚掌和尾根。其他猫咪表情图只作神态参考 |
| [Cat Cursor](https://github.com/brocketdesign/cat-cursor) | 鼠标跟随、摆姿势和画角色如何分工 | 参考它拆分 Follower、Pose、Rig 和 Renderer 的思路。这里用浏览器事件、JavaScript 和 WebGL2 独立实现，交互限于网页画布 |
| [多伦多大学的参数曲线讲义](https://www.dgp.toronto.edu/~karan/courses/csc418/fall_2002/notes/curves.html) | 怎样用少量控制点画出连续的尾巴 | [三次 B 样条](../motion-lab/math.js)控制中心线。距离场版沿它排胶囊，网格版沿它排尾骨。身体表面的光顺另由 Blender 细分完成 |
| [View-Dependent Geometry](https://www.eecs.umich.edu/courses/eecs498-2/papers/rademacher99.pdf) | 同一刚性模型很难满足每张插画里的脸部比例 | 借鉴随视角调整造型的思路。网页在[面部着色器](renderer.js)中小幅调整双眼共用的投影，保留统一眼距。没有为每个角度制作一套网格 |
| [《GUILTY GEAR Xrd》角色建模讲座第三部分报道](https://gamemakers.jp/article/2025_05_22_103962/) · [Lasengle 的视角驱动变形访谈](https://cgworld.jp/special-feature/202611-lasengle.html) | 斜侧脸怎样保留近眼轮廓，让远眼自然绕向脸侧 | 前者讲眼尾顺着眼球向后弯，后者介绍随镜头修正五官。黑猫把视角修正施加在双眼共用的中点和眼轴上，每只眼只改变形状和可见范围。用连续转头检查投影眼距 |

有关胶囊接缝为什么会鼓起、眼睛如何落到椭球表面，可以继续读[原型的几何推导](../motion-lab/README.md#为什么关节处容易起波浪)和 [PBRT 的球面求交](https://www.pbr-book.org/4ed/Shapes/Spheres)。网格版直接在头部三角形上画眼睛。

## 骨骼与关节

- [Australian Cat Federation 的术语图册](https://www.acf.asn.au/notices/notices/Documents/ACFFelineTerminology%20-%20July2024.pdf#page=8)帮助辨认后腿的膝、跗关节和脚掌。坐下时保留膝向前、跗部向后折的结构，粗短的外形可以盖住关节。
- Tyler Martin 和 Michael Neff 的 [Interactive Quadruped Animation，尤其第 5–6 页](https://web.cs.ucdavis.edu/~neff/papers/CAT_MiG.pdf#page=5)是理解整套动作系统的首选。看作者怎样把移动路线、骨盆运动、腿部反解、头部瞄准和尾部跟随分开。项目用程序生成步态和控制点，保留了这种分工。
- [Simple Two Joint IK](https://theorangeduck.com/page/simple-two-joint)用图解释给定两段长度和末端目标后怎样弯曲关节。对照 [jointChain](../motion-lab/motion.js) 看，前腿以肩和腕为两端，后腿以髋和跗关节为两端。具体弯向哪一侧由姿势决定。
- [Morph](https://github.com/houskan/morph) 可用来观察四足动物的骨架比例与步态参数怎样关联。项目直接在 [Blender 脚本](make_model.py)中生成绑定姿势和顶点组，没有引入该插件。

## 动作与表演

**《猫猫的奇幻漂流》（Flow）主要影响观察和审片方法。** [动画导演 Léo Silly-Pélissier 的访谈](https://www.foxrenderfarm.com/news/the-spirit-of-flow-an-interview-with-animation-director-leo-silly-pelissier/)谈到镜头可能在动画完成后继续调整，姿势必须经得起换角度。[导演 Gints Zilbalodis 的访谈](https://www.cartoonbrew.com/feature-film/gints-zilbalodis-on-the-improvisational-filmmaking-style-of-flow-244052.html)介绍了摄影机与角色一起调度的过程。对应到 Demo，先暂停并转一圈看轮廓与穿插，再固定机位慢放看承重和节奏。

用带时间戳的分镜截图定位片段，再逐帧回看影片。走跑、蜷卧、跳下和进食的[片段时间码与观察记录](README.md#从观察到动画)保留在使用说明中。网页里的动作由程序生成，影片和分镜仅用于观察。

| 真猫资料 | 建议重点看 | 转化成的动画选择 |
| --- | --- | --- |
| [Whole Body Mechanics of Stealthy Walking in Cats](https://journals.plos.org/plosone/article?id=10.1371/journal.pone.0003808) | 补充视频 S1、S2 中身体收低和较直立时的差异 | 让胸廓和骨盆能分别升降，观察脚接地时身体如何经过支点。这组素材用于步行参考 |
| [肩带的功能分析](https://pubmed.ncbi.nlm.nih.gov/642016/) · [肩胛运动的 X 光研究](https://pubmed.ncbi.nlm.nih.gov/8714697/) | 抬脚时肩胛相对胸廓前移，支撑时后移 | [肩胛骨架](skeleton.js)随前肢移动，肩根也参与迈步 |
| [Head Movement During Walking in the Cat](https://pmc.ncbi.nlm.nih.gov/articles/PMC4986613/) · [Gaze Coordination with Strides](https://pubmed.ncbi.nlm.nih.gov/31460673/) | 肩背、头和视线各自变化的时机 | 头部保留独立起伏，视线可以先于整只猫换向 |
| [Stabilization of Cat Paw Trajectory，图 1](https://pmc.ncbi.nlm.nih.gov/articles/PMC4137248/) | 分开看肩髋位移、肢段转动和最终爪垫轨迹 | 先定爪垫轨迹，再反推关节。追逐时另加支撑脚位置约束 |
| [猫慢眨眼研究](https://pmc.ncbi.nlm.nih.gov/articles/PMC7536207/) · [TICA 的身体语言介绍](https://tica.org/blogs/cat-talk-understanding-the-language-of-our-feline-friends/) | 眯眼、闭合、睁开的过程，以及尾巴的高度和摆动 | 用眼睑弧线和尾姿表达情绪。生气时压低内眼角、专注时扩瞳的幅度与触发条件属于角色表演设计 |

## 场景与植被

- [银杏](https://plants.ces.ncsu.edu/plants/ginkgo-biloba/)和[鸡爪槭](https://landscapeplants.oregonstate.edu/plants/acer-palmatum)的植物资料用于确定树冠比例、扇形与掌形的叶缘，以及金黄和红橙两组秋色。小院放大了落叶，方便从固定机位观察黑猫追逐的目标。
- [Fernando 的 Percentage-Closer Soft Shadows](https://developer.download.nvidia.com/shaderlibrary/docs/shadow_PCSS.pdf)介绍了如何先搜索遮挡物，再估计半影宽度并过滤阴影。小院采用正交日光投影，以高度差近似半影宽度，复用已有的院子深度图。
- [登录页画作与提示词](../scenes/README.md)中的「长廊听雨」「林中小憩」提供了木廊的构图和光色参考。[木廊制作说明](README.md#木廊绘景习作)记录了 Blender 布局、ImageGen 绘景和投回固定机位的流程。
- [Ghislain Girardot 的风格化树木](https://cremuss.artstation.com/projects/Vyz12R)用来观察叶簇的外轮廓和内部明暗。小院用[可重复摆放的花瓣、折叶和枝簇](make_yard.py)建立层次，镜头外的树冠同时决定地面的阴影轮廓。
- [Runions、Lane 与 Prusinkiewicz 的树形建模论文](https://diglib.eg.org/items/b5d756ee-0ab3-436e-a5cb-617d50df78fb)讨论枝条如何争取生长空间。小院只借用了分枝分布的思路，沿弯曲的主干错开分叉高度，用不同冠幅、枝长和方向形成留白。这里没有运行论文中的空间殖民算法。
- [Meadows 的植被制作](https://80.lv/articles/meadows-creating-stylized-nature-in-ue4)介绍用树冠体积控制叶片分布和法线。小院的太阳会移动，叶影需要从不同角度都能读出叶形，所以枝头实例化带弧度的三维叶簇。
- [Antonin Pardon 的 Hidden Pathway 制作拆解](https://80.lv/articles/breakdown-how-to-create-a-peaceful-fantasy-nature-environment)把树冠造型、植被着色和构图用光放在一起讲。小院采用非对称冠层、整丛与单叶两个尺度的颜色变化，以及暖阳和冷阴的对比。[网页着色器](daylight.js)复用日照和世界坐标，省去额外的聚光灯、虚拟纹理与后处理通道。
- [GPU Gems 3 第 6 章](https://developer.nvidia.com/gpugems/gpugems3/part-i-geometry/chapter-6-gpu-generated-procedural-wind-animations-trees)讨论树木的程序化风动，[第 16 章](https://developer.nvidia.com/gpugems/gpugems3/part-iii-rendering/chapter-16-vegetation-procedural-animation-and-shading-crysis)区分整株弯曲与叶片细动。小院用根部高度、位置和时间控制形变，相机和阴影共用[同一个顶点着色器](daylight.js)。

## 画风与渲染

| 参考 | 对我们有用的部分 | 采用范围 |
| --- | --- | --- |
| [《罪恶装备 Xrd》GDC 制作分享](https://media.gdcvault.com/gdc2015/presentations/Motomura_Junya_GuiltyGearXrd.pdf#page=14) | 第 14–15 页看二维设计如何约束三维造型，第 21 页看法线变化为什么会破坏赛璐璐色块 | 保留人为设计明暗分区的原则。独立展示用两档明暗，小院减少角色自身的明暗切分。没有沿用逐处手修法线的整套流程 |
| [Untitled Goose Game 官方画面](https://goose.game/) | 看角色、房屋、植物和道具怎样用简洁轮廓与色块共处 | 小院的主要美术参考。简化材质、弱化粗描边，同时保留项目自己的日照变化。这里仅依据公开画面讨论视觉效果 |
| [Ray Tracing NPR-Style Feature Lines](https://www.sci.utah.edu/~roni/for-roni/NPR-lines/NPR-lines.NPAR09.pdf) | 区分物体外轮廓和表面之间的分界 | 网页在屏幕空间读取相邻像素的深度和部位，决定勾线或压暗。没有使用光线追踪 |
| [Shapeshift Labs Ink Studio](https://github.com/siliconjungle/shapeshift-labs-ink-studio) | 研究过把距离场实体烘焙成像素风格的高斯点元再渲染的方案 | 只作路线比较。现有网格可直接复用蒙皮、实例和阴影绘制，因而保留三角形光栅化，没有增加点元资产和渲染器 |

查看[木廊与小院的实机对比](TECHNIQUE.md#场景)，以及[两套材质的分工](TECHNIQUE.md#画风)。

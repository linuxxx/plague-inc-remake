/* Chinese presentation only; original IDs, values and English text live in DemonData. */
(function(root){
const names={
'Head In The Clouds':['心向云端','远途附身'],'Aviator':['飞行者','远途附身'],'Enhanced Possession':['强化附身','附身控制'],'Supreme Possession':['至高附身','附身控制'],'Seafaring':['远洋旅行','远途附身'],'Naval Mind':['航海意志','远途附身'],'Additive Focus':['多重专注','城市链接'],'Multiplicative Focus':['倍增专注','城市链接'],'Exponential Focus':['指数专注','城市链接'],'Shrewd Gaze':['敏锐凝视','乡野链接'],'Farsighted':['远视','乡野链接'],'Visionary Grasp':['远域掌控','乡野链接'],'Total Control':['完全控制','附身控制'],'Possession':['附身','附身控制'],
'Increased Host Understanding':['宿主理解Ⅰ','伪装'],'Moderate Host Understanding':['宿主理解Ⅱ','伪装'],'Total Host Understanding':['宿主理解Ⅲ','伪装'],'Alter Memory':['修改记忆','阻碍研究'],'Selective Ambiguity':['选择性混淆','阻碍研究'],'Selective Amnesia':['选择性遗忘','阻碍研究'],'Sins':['罪孽Ⅰ','罪孽力量'],'Sins II':['罪孽Ⅱ','罪孽力量'],'Sins III':['罪孽Ⅲ','罪孽力量'],
'Demonic Influence':['恶魔影响','情绪起点'],'Fear':['恐惧','恐惧路线'],'Pain':['痛苦','痛苦路线'],'Hatred':['憎恨','憎恨路线'],'Ghoul':['食尸鬼','憎恨路线'],'Enemy Priority':['优先攻击驱魔者','憎恨路线'],'Altered Reality':['扭曲现实','恐惧路线'],'Heart Break':['碎心','痛苦路线'],'Bladed Arm':['刃臂','憎恨路线'],'Suicidal':['自毁倾向','痛苦路线'],'Despair':['绝望','痛苦路线'],'Hateful Brooding':['怨恨沉思','憎恨路线'],'Headache':['头痛','痛苦路线'],'Whispers':['低语','恐惧路线'],'Hot Temper':['暴躁','憎恨路线'],'Malice':['恶意','憎恨路线'],'Sensitive':['敏感','痛苦路线'],'Impaired Movement':['行动受损','痛苦路线'],'Suffocate':['窒息','痛苦路线'],'Painful Nostalgia':['痛苦回忆','痛苦路线'],'Clot':['凝结','痛苦路线'],'Impalement':['穿刺','痛苦路线'],'Murderous':['杀戮欲','憎恨路线'],'Adrenaline Rage':['狂怒','憎恨路线'],'Malicious Cunning':['恶意狡诈','憎恨路线'],'Feeding On Fear':['以恐惧为食','恐惧路线'],'Flash Image':['闪现幻象','恐惧路线'],'Explosive Rage':['爆裂怒火','憎恨路线'],'Phantoms':['幻影','恐惧路线'],'Hoarding Horror':['积蓄惊骇','恐惧路线'],'Gluttony of Terror':['吞噬恐怖','恐惧路线'],'Night-Terrors':['夜惊','恐惧路线'],'Hell':['地狱幻境','恐惧路线'],'Mindless Terror':['无心恐惧','恐惧路线']};
const events={
'Cure Started':['人类开始反击','人类已发现恶魔，研究人员与宗教力量开始联合研究驱魔解药。'],
'Cure 25%':['驱魔方案成形','解药研究达到四分之一，驱魔方案正在成形。'],
'Cure 50%':['驱魔力量增强','解药研究已经过半。'],
'Cure 75%':['驱魔即将完成','解药研究接近完成，留给恶魔的时间不多了。'],
'Cure Done':['驱魔准备完成','驱魔方案已经完成，恶魔即将被消灭。'],
'Faithful':['纯净','宗教实践让人类的心灵更难链接，原场景传染属性减10。'],
'Corrupt':['腐化','人类更容易受到腐化，原场景传染属性加10。'],
'Null':['平静开局','本局没有开局信仰修正。'],'Null 2':['平静开局','本局没有开局信仰修正。'],
'Ghoul Attack':['恶魔发动袭击','憎恨化作食尸鬼，人类开始面临直接袭击。'],
'Provoked':['挑衅','低语与暴躁共同激化冲突：传染加10、严重性加5。'],
'Disarray':['失序','敏感与夜惊相互作用，使研究效率显著下降。'],
'Malice News':['紧张局势','恶意蔓延，国家内外的紧张局势加剧。'],
'War':['战争','杀戮欲与紧张局势引发战争，致死属性加15。'],
'Holding Back':['人类抵抗食尸鬼','链接尚不足，人类军队压制食尸鬼：传染减7、致死减13。'],
'Take Back':['食尸鬼击溃抵抗','刃臂或爆裂怒火帮助食尸鬼夺回力量。'],
'Infected Ghoul Win':['抵抗遭到瓦解','链接人数超过未链接人数，食尸鬼夺回被压制的力量。'],
'Spew':['狂怒之血','凝结与食尸鬼形成组合，原场景传染属性加10。'],
'Win':['如同野兽','憎恨使人类互相毁灭；剩余生命仍须结算。'],
'Win Fear':['他们的地狱','恐惧已经支配绝大多数人；本局仍须消灭剩余人类。'],
'Win Pain':['刻骨之痛','痛苦席卷世界；剩余生命仍须结算。'],
'Infected All':['全人类已链接','所有存活的人类都已处于恶魔的链接之中。'],
'Win Null':['人类的终章','人类已濒临灭绝，最后的生命仍在抵抗。']};
const actions=['关闭陆路边境','关闭机场','关闭海港','实施宵禁','宣布国家紧急状态','实施戒严','集中处理遗体','启用集体墓地','焚烧遗体','关闭公共建筑','关闭医院','发布全球危机警报','建立创伤中心','批准人体实验','研究投入Ⅰ','研究投入Ⅱ','研究投入Ⅲ','研究投入Ⅳ','研究投入Ⅴ','研究投入Ⅵ','研究投入Ⅶ','研究投入Ⅷ','研究投入Ⅸ','研究投入Ⅹ','政府失守','政府崩溃','关闭移动网络','关闭互联网','加强社区巡逻'];
root.DemonLocale={names,events,actions};
})(typeof window==='undefined'?globalThis:window);

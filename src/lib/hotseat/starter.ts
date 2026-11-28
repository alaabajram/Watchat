// The first host and a hand-written bilingual episode, so Daily Hot Seat works end to end before Claude
// generates anything. Everything here is editable in Admin → Hot Seat.

import type { Package, T } from "./types";

const t = (ar: string, en: string): T => ({ ar, en });
const r = (ar: string, en: string, next?: string) => ({ text: t(ar, en), ...(next ? { next } : {}) });

export const STARTER_HOST = {
  slug: "layla-hotseat",
  nameAr: "ليلى",
  nameEn: "Layla",
  synopsis:
    "Layla is a 32-year-old Lebanese woman. She's funny, sarcastic, brutally honest, curious and loves discussing relationships, friendships and social behaviour. She has a playful sense of humour and isn't afraid to challenge people's opinions. She speaks casually, like a close friend, and occasionally uses Lebanese expressions.",
  language: "both",
};

export const STARTER_EPISODE: Package = {
  title: t("المسامحة والإكس", "Forgiveness & the ex"),
  topic: t("تسامح شريكك إذا اكتشفت إنه يراسل الإكس بالسر؟", "Would you forgive your partner for secretly messaging their ex?"),
  description: t("ليلى بتحطك على الكرسي الساخن: الثقة، الإكس، والصديق اللي بيعرف وما بيحكي.", "Layla puts you in the hot seat: trust, the ex, and the friend who knew and said nothing."),
  opening: [
    t("أهلا وسهلا عالكرسي الساخن! 🔥\nموضوع اليوم ممكن يوقّعك بمشكلة…\nخلّينا نشوف قدّيش إنت صريح. جاهز؟", "Welcome to the Hot Seat! 🔥\nToday's topic might get you into trouble.\nLet's see how honest you really are. Ready?"),
    t("يا هلا! 🔥 اليوم ما في مجاملات، بس الحقيقة.\nقلبك قوي؟ يلا نبلّش؟", "Hey you! 🔥 No sugar-coating today, just the truth.\nIs your heart strong enough? Shall we start?"),
  ],
  ready: { go: t("يلا!", "Let's go!"), unsure: t("مش متأكد 😂", "I'm not sure about this 😂") },
  readyReactions: {
    go: [t("هيك بحبك! 😎", "That's the spirit! 😎"), t("شجاع… أو ما بتعرف شو ناطرك 😂", "Brave… or you have no idea what's coming 😂")],
    unsure: [t("ولا يهمك، ما بعض 😂 بس ما في رجعة.", "Relax, I don't bite 😂 But there's no going back now."), t("خايف؟ طبيعي. الجماعة الصريحين دايماً بيخافوا بالأول 😏", "Scared? Normal. Honest people always are at first 😏")],
  },
  stages: [
    {
      id: "main",
      kind: "question",
      ask: [
        t("يلا هالمرة الجدية:\nبتسامح شريكك إذا اكتشفت إنه عم يراسل الإكس تبعه بالسر؟", "Here we go.\nWould you forgive your partner if you discovered they were secretly messaging their ex?"),
      ],
      options: [
        { id: "no", label: t("أبداً، مستحيل", "Absolutely not"), intent: "disagree", points: { ice: 3, detector: 1 } },
        { id: "depends", label: t("على حسب شو كانوا يحكوا", "Depends what they were discussing"), intent: "conditional", points: { negotiator: 3, diplomat: 1 } },
        { id: "yes", label: t("إيه، كل واحد بيستاهل فرصة تانية", "Yes, everyone deserves a second chance"), intent: "agree", points: { therapist: 3 } },
      ],
      poll: true,
      next: "dep",
      reactions: {
        disagree: [
          r("واو. ما في فرصة تانية معك! 😂\nبس خلّيني صعّبها عليك شوي…", "Wow. No second chances with you! 😂\nBut let me make this more interesting…", "no"),
          r("أوكي، عندك خطوط حمرا وواضحة 🚩 بحترم.\nبس استنى…", "Okay, red lines and very clear ones 🚩 Respect.\nBut wait…", "no"),
        ],
        agree: [
          r("إنت أكيد أطيب من أغلب الناس 😇", "You're clearly more forgiving than most people 😇", "yes"),
          r("قلبك أبيض! أو يمكن ساذج شوي؟ 😏 منشوف.", "What a big heart! Or maybe a little naive? 😏 Let's see.", "yes"),
        ],
        conditional: [
          r("آه، جواب الدبلوماسيين! 😂", "Ah, the diplomatic answer! 😂", "dep"),
          r("يعني في شروط وأحكام 📜 خلّينا نقرأ البنود الصغيرة.", "So there are terms and conditions 📜 Let's read the small print.", "dep"),
        ],
        unsure: [r("محتار؟ طبيعي، الموضوع مش سهل 😅", "Torn? Fair enough, it's not easy 😅", "dep"), r("«ما بعرف» مش جواب يا حبيبي 😂 بس رح ساعدك تقرر.", "“I don't know” isn't an answer, habibi 😂 But I'll help you decide.", "dep")],
        funny: [r("هههه بتضحك هلق، بس استنى لتشوف السؤال الجاي 😂", "Haha, laugh now — wait until the next question 😂", "dep"), r("حس الفكاهة حلو، بس ما رح تهرب منّي 😏", "Love the humour, but you won't escape me 😏", "dep")],
        emotional: [r("حسّيت إنو الموضوع لمسك 💔 خذ راحتك.", "I can tell this one hits close to home 💔 Take your time.", "no"), r("آخ، الثقة لما تنكسر بتوجع كتير 💔", "Oof, broken trust really hurts 💔", "no")],
        unexpected: [r("مممم جواب ما توقعته 😅 بس خلّينا نكمل.", "Hmm, didn't see that answer coming 😅 Let's keep going.", "dep"), r("أوكي… سجّلتها 📝 خلّيني دقّق أكتر.", "Okay… noted 📝 Let me dig a little deeper.", "dep")],
        changed_mind: [r("غيّرت رأيك بهالسرعة؟ 😂 كنت عارفة!", "Changed your mind already? 😂 I knew it!", "dep")],
        refuse: [r("ما بدك تجاوب؟ 😏 أوكي، بس الجاي ما رح تهرب منه.", "Not answering? 😏 Fine, but you won't dodge the next one.", "dep")],
      },
      keywords: {
        disagree: ["never forgive", "ما بسامح", "ما اسامح", "خيانه"],
        agree: ["forgive", "second chance", "بسامح", "اسامح", "فرصه"],
        conditional: ["what they said", "talking about", "شو كانوا", "حسب الكلام"],
      },
    },
    {
      id: "no",
      kind: "question",
      ask: [t("طيب، وإذا صرلكن عشر سنين مع بعض، وهيدي أول غلطة غبية؟", "Interesting. So trust is everything for you. But what if you'd been together ten years and it was one stupid mistake?")],
      options: [
        { id: "still", label: t("برضو لا", "Still no"), intent: "disagree", points: { ice: 2, detector: 2 } },
        { id: "ten", label: t("عشر سنين بتفرق", "Ten years changes things"), intent: "agree", points: { therapist: 2, negotiator: 1 } },
        { id: "time", label: t("بدي وقت فكّر", "I'd need time"), intent: "conditional", points: { diplomat: 2 } },
      ],
      poll: true,
      next: "twist",
      reactions: {
        disagree: [r("حديد! 🧊 ما في شي بيذوّبك.", "Made of steel! 🧊 Nothing melts you."), r("عشر سنين وما في شفقة؟ 😳 إنت قاسي… بحبها.", "Ten years and still no mercy? 😳 Harsh… I like it.")],
        agree: [r("آه هلق صار في رحمة 😂 العشرة ما بتهون.", "Ah, now there's some mercy 😂 History counts."), r("يعني السنين بتشتري سماح؟ مثير للاهتمام 🤔", "So years buy forgiveness? Interesting 🤔")],
        conditional: [r("بدك وقت… يعني القلب بيقول إيه والعقل بيقول لا 😅", "You need time… so your heart says yes and your head says no 😅"), r("الوقت بيحل كل شي، أو بيخرّبه أكتر 😏", "Time fixes everything… or makes it worse 😏")],
        unsure: [r("محتار بين المبدأ والعشرة؟ مفهوم.", "Torn between principles and history? Understandable.")],
        funny: [r("ضحكتني! بس الجد جاي 😂", "You made me laugh! But the serious part is coming 😂")],
        emotional: [r("واضح إنو إلك تجربة 💔 ما تخاف، هون منحكي براحتنا.", "Sounds like you've lived something like this 💔 It's a safe space here.")],
        unexpected: [r("جوابك محيّرني 😅 بس يلا عالتحدي الكبير.", "Your answer puzzles me 😅 On to the big challenge then.")],
        changed_mind: [r("ههه تراجعت! العشر سنين أثّروا فيك 😂", "Haha, you backed down! Those ten years got to you 😂")],
        refuse: [r("صمت… والصمت أحياناً جواب 😏", "Silence… and sometimes silence is an answer 😏")],
      },
      keywords: { disagree: ["still", "برضو", "كمان لا"], agree: ["ten years", "عشر سنين", "العشره"], conditional: ["time", "وقت"] },
    },
    {
      id: "yes",
      kind: "question",
      ask: [t("بس قلّي بصراحة: المسامحة يعني ترجع تثق فيه متل قبل؟", "But does forgiving someone mean you'd actually trust them again?")],
      options: [
        { id: "full", label: t("إيه، صفحة جديدة", "Yes, a clean slate"), intent: "agree", points: { therapist: 3 } },
        { id: "notrust", label: t("بسامح بس ما بنسى", "Forgive, yes. Trust, no"), intent: "conditional", points: { negotiator: 2, detector: 1 } },
        { id: "honest", label: t("بصراحة لا", "Honestly, no"), intent: "disagree", points: { detector: 2 } },
      ],
      poll: true,
      next: "twist",
      reactions: {
        agree: [r("صفحة بيضا؟! إنت معالج نفسي متنكّر 😂", "A clean slate?! You're a therapist in disguise 😂"), r("ثقة كاملة؟ يا ريت كل الناس متلك 😇", "Full trust? If only everyone were like you 😇")],
        conditional: [r("«بسامح بس ما بنسى» — الجملة المفضّلة عند كل اللبنانيين 😂", "“I forgive but I don't forget” — everyone's favourite line 😂"), r("ذكي. المسامحة شي والثقة شي تاني 🧠", "Smart. Forgiveness and trust are two different things 🧠")],
        disagree: [r("يعني بتسامح بالكلام بس 😏 صريح، بحترمك.", "So you forgive in words only 😏 Honest — I respect that.")],
        unsure: [r("محتار؟ حتى أنا ما بعرف شو بعمل بصراحة 😅", "Torn? Honestly, so would I be 😅")],
        funny: [r("هههه ما بتعرف تكون جدّي ولا دقيقة؟ 😂", "Haha, can't be serious for one minute, can you? 😂")],
        emotional: [r("الثقة متل المراية، إذا انكسرت… 💔", "Trust is like a mirror — once it cracks… 💔")],
        unexpected: [r("أوكي، فلسفة جديدة 😅 منكمل.", "Okay, a new philosophy 😅 Moving on.")],
        changed_mind: [r("غيّرت رأيك؟ يعني الطيبة إلها حدود 😏", "Changed your mind? So kindness has limits after all 😏")],
        refuse: [r("سكتت؟ 😏 منحسبها «لا».", "No answer? 😏 I'll count that as a “no”.")],
      },
      keywords: { agree: ["clean slate", "trust again", "صفحه جديده", "بثق"], conditional: ["dont forget", "ما بنسى", "ما انسى"], disagree: ["honestly no", "بصراحه لا"] },
    },
    {
      id: "dep",
      kind: "question",
      ask: [t("طيب، شو بالضبط اللي بيحدد قرارك؟", "So what exactly would decide it for you?")],
      options: [
        { id: "words", label: t("شو كاتبين لبعض", "What they wrote to each other"), intent: "conditional", points: { negotiator: 2 } },
        { id: "told", label: t("إذا خبّرني قبل ما إكتشف", "Whether they told me first"), intent: "emotional", points: { detector: 1, therapist: 1 } },
        { id: "how", label: t("كيف عرفت", "How I found out"), intent: "conditional", points: { diplomat: 2 } },
      ],
      poll: true,
      next: "twist",
      reactions: {
        conditional: [r("التفاصيل بتفرق معك، واضح 🧐", "Details matter to you, I see 🧐"), r("محقق من جوّا 🕵️ كل دليل إلو حساب.", "A detective at heart 🕵️ Every clue counts.")],
        emotional: [r("الصراحة أهم شي عندك. حلو 👏", "Honesty matters most to you. Love it 👏"), r("يعني إذا خبّرك، بتسامح؟ ناعم من جوّا 😏", "So if they told you, you'd forgive? Soft on the inside 😏")],
        unsure: [r("لسا محتار؟ يمكن السؤال الجاي يحسمها 🤔", "Still deciding? The next one might settle it 🤔")],
        agree: [r("أوكي، فهمت عليك 👍", "Okay, I hear you 👍")],
        disagree: [r("يعني ولا شي من هول؟ صعب ترضيك 😂", "None of the above? Hard to please 😂")],
        funny: [r("ههههه ما في أمل معك 😂", "Hahaha, you're hopeless 😂")],
        unexpected: [r("نقطة ما خطرت عبالي 😅 يلا عالتحدي.", "A point I hadn't thought of 😅 On to the challenge.")],
        changed_mind: [r("وصلنا لمرحلة تغيير الآراء 😂", "We've reached the changing-your-mind stage 😂")],
        refuse: [r("ما بدك تحدد؟ دبلوماسي حتى النهاية 😏", "Won't pick? Diplomatic to the end 😏")],
      },
      keywords: { conditional: ["messages", "wrote", "الرسايل", "كاتبين"], emotional: ["told me", "honest", "خبرني", "صراحه"], unsure: ["found out", "عرفت", "اكتشفت"] },
    },
    {
      id: "twist",
      kind: "twist",
      ask: [
        t(
          "أوكي، هلق إنت عالكرسي الساخن 🔥\nتخيّل صاحبك المقرّب بيعرف إنو شريكك عم يخونك، وما خبّرك.\nمين الأسوأ؟",
          "Okay, now I'm putting YOU in the hot seat 🔥\nImagine your best friend knows your partner is cheating but never tells you.\nWho is worse?",
        ),
      ],
      options: [
        { id: "partner", label: t("الشريك", "Your partner"), intent: "agree", points: { ice: 1, therapist: 1 } },
        { id: "friend", label: t("الصاحب", "Your best friend"), intent: "disagree", points: { detector: 2 } },
        { id: "both", label: t("التنين متل بعض", "Both equally guilty"), intent: "conditional", points: { diplomat: 2, ice: 1 } },
      ],
      poll: true,
      next: "verdict",
      reactions: {
        agree: [r("الشريك؟ يعني الصاحب ببراءة؟ 😏 كريم معه.", "The partner? So the friend walks free? 😏 Generous."), r("منطقي، هو اللي وعد مش الصاحب 🤷‍♀️", "Logical — the partner made the promise, not the friend 🤷‍♀️")],
        disagree: [r("الصاحب!! 😳 يعني خيانة الصداقة أصعب عندك.", "The friend!! 😳 So betrayal by a friend hurts you more."), r("واو، الصاحب أسوأ؟ ما في رحمة للأصحاب 😂", "Wow, the friend is worse? No mercy for friends 😂")],
        conditional: [r("التنين؟ عدالة كاملة ⚖️ ما حدا بيفلت منك.", "Both? Total justice ⚖️ Nobody escapes you."), r("الجواب الآمن 😏 بس صحيح.", "The safe answer 😏 But fair.")],
        unsure: [r("صعبة هيدي، بعرف 😅", "That's a tough one, I know 😅")],
        funny: [r("هههه حتى بهيك موقف بتمزح 😂", "Haha, joking even now 😂")],
        emotional: [r("آخ… هيدا السيناريو بيوجع 💔", "Ouch… that scenario hurts 💔")],
        unexpected: [r("جواب مبدع 😅 خلّيني إحسب النتيجة.", "Creative answer 😅 Let me add it all up.")],
        changed_mind: [r("بالآخر غيّرت رأيك؟ 😂", "Changing your mind at the very end? 😂")],
        refuse: [r("هربت بآخر سؤال؟ 😏 ماشي.", "Dodging the final question? 😏 Fine.")],
      },
      keywords: {
        agree: ["partner", "the partner", "a", "شريكي", "الشريك", "حبيبي"],
        disagree: ["friend", "best friend", "b", "صاحبي", "الصاحب", "صديقي"],
        conditional: ["both", "equally", "c", "التنين", "الاثنين", "كلهم"],
      },
    },
  ],
  verdicts: [
    { id: "ice", emoji: "🧊", name: t("ملكة/ملك الجليد", "The Ice Queen"), description: t("ما في فرص تانية.", "No second chances."), commentary: t("قلبك مقفول بمفتاح، والمفتاح مرمي بالبحر 😂", "Your heart is locked and the key's at the bottom of the sea 😂"), share: t("طلعلي «ملكة الجليد» 🧊 بالكرسي الساخن. وإنت شو طلعلك؟", "I got “The Ice Queen” 🧊 on the Hot Seat. What did you get?") },
    { id: "therapist", emoji: "🛋️", name: t("المعالج النفسي", "The Human Therapist"), description: t("بتسامح الكل.", "You forgive everyone."), commentary: t("الناس بتحكيلك أسرارها وإنت بتحطلهن مخدّة 😇", "People tell you their secrets and you hand them a cushion 😇"), share: t("طلعلي «المعالج النفسي» 🛋️ بالكرسي الساخن. وإنت؟", "I got “The Human Therapist” 🛋️ on the Hot Seat. What did you get?") },
    { id: "negotiator", emoji: "🤝", name: t("المفاوض المحترف", "The Master Negotiator"), description: t("كل شي إلو شروط.", "Everything has conditions."), commentary: t("عندك عقد لكل علاقة، وبند جزائي كمان 📜", "You've got a contract for every relationship — with penalty clauses 📜"), share: t("طلعلي «المفاوض المحترف» 🤝 بالكرسي الساخن. وإنت؟", "I got “The Master Negotiator” 🤝 on the Hot Seat. What did you get?") },
    { id: "detector", emoji: "🚩", name: t("كاشف الريد فلاغ", "The Walking Red Flag Detector"), description: t("ما حدا بيفوت عليك.", "Nobody gets past you."), commentary: t("بتشم الريد فلاغ من آخر الشارع 🚩🚩🚩", "You can smell a red flag from the end of the street 🚩🚩🚩"), share: t("طلعلي «كاشف الريد فلاغ» 🚩 بالكرسي الساخن. وإنت؟", "I got “The Walking Red Flag Detector” 🚩 on the Hot Seat. What did you get?") },
    { id: "diplomat", emoji: "🕊️", name: t("الدبلوماسي", "The Diplomat"), description: t("بتعرف تهرب من إنك تختار طرف.", "You somehow avoid taking sides."), commentary: t("لو كنت بالأمم المتحدة كان العالم بألف خير 😂", "If you ran the UN, we'd have world peace 😂"), share: t("طلعلي «الدبلوماسي» 🕊️ بالكرسي الساخن. وإنت؟", "I got “The Diplomat” 🕊️ on the Hot Seat. What did you get?") },
  ],
  verdictIntro: [t("طيب… جمعت كل أجوبتك، وهيدا حكمي:", "Alright… I've added up all your answers. Here's my verdict:")],
  closing: [t("كانت حلقة حلوة! ارجع بكرا، بوعدك السؤال رح يكون أخطر 🔥", "Well, that was interesting. Come back tomorrow — I promise I'll ask something even more dangerous. 🔥")],
  fallbacks: {
    lowConfidence: [t("مممم، فهمت عليك نص نص 😅 خلّينا نكمل.", "Hmm, I half get you 😅 Let's keep going."), t("جواب غريب… بس عجبني 😂", "Unusual answer… I kind of like it 😂")],
    question: [t("أنا اللي بسأل هون 😏", "I'm the one asking the questions here 😏")],
    inappropriate: [t("خلّينا نحافظ عالذوق 😇 جرّب تجاوب بطريقة تانية.", "Let's keep it classy 😇 Try answering another way.")],
    refuse: [t("أوكي، «بدون تعليق» 😏", "Fine — “no comment” 😏")],
  },
};

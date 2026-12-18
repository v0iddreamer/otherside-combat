/**
 * Onde vive cada adversário do compêndio fu-azure-compendia (Adversaries), para o gerador de encontros.
 * Chave: _id da ficha no pacote. Valor: [terrenos separados por vírgula, marcas].
 * Marcas: n = mais comum à noite, m = aparece em masmorra.
 * Vilões e campeões 3+ ficam fora (são chefes, o mestre escolhe). Rascunho de 17/12 para o Luan revisar;
 * o mestre ainda ajusta cada terreno no Foundry (CRIATURAS DO TERRENO), e o ajuste dele vence.
 */
export const AZURE_ADVERSARIES = 'fu-azure-compendia.adversaries';

export const AZURE_HABITATS = {
  'iRfdbDZ481xHbltE': ['assentamento', ''], // Acolyte
  'QXxl7mDDFBWfmQFa': ['floresta,pantano', ''], // Anaconda
  'gpTfSiDNCD0W3QLq': ['ruina', 'm'], // Animated Armor
  'I8w6g4gr2ZnYm2KQ': ['assentamento', ''], // Animated Broom
  'HUAT5pLuLoSA8Fyy': ['ruina', 'm'], // Animated Statue
  'My7yXpsPaC4HQj9D': ['campo', ''], // Ant
  'WcI9xGNLz5uxcJDH': ['estrada', ''], // Archer
  'hYYZbe2dXslpqTEA': ['assentamento,estrada', 'n'], // Assassin
  '4AQK5rdzs67gORIf': ['bosque,campo', ''], // Assassin Bee
  '5ImYWXwLjWT09dcU': ['floresta', ''], // Assassin Vine
  'cWQY0c2060AUCBJf': ['assentamento,estrada', ''], // Axe Knight
  'jNleSOqq3PtajsMa': ['pantano,ruina', 'nm'], // Banshee
  'gsXOqFcmqMMuDsNj': ['', 'nm'], // Berserker
  'eRHuGo9cEfUzVkEC': ['colina,estrada,floresta,gelo', 'n'], // Black Wolf
  'LYDRokVrQiEzQccT': ['', 'nm'], // Blade Colossus
  'snlRDij1VNVGFY6q': ['', 'nm'], // Blade Hulk
  'y9ehtLpHEqy4gLvD': ['pantano', 'nm'], // Blood Raven
  '4yNZKwhoXbOb1uI5': ['bosque,campo,colina', ''], // Boar
  'gT3yVNaojY0KBbiK': ['ruina', 'm'], // Bomber
  '5Z1yYxnkyqqUfdvQ': ['assentamento,estrada', ''], // Brawler
  'vGaBWQ2agl36VOko': ['deserto', ''], // Cactus Leshy
  'wcwtuyTc1PmxYM8a': ['bosque,campo', ''], // Caterpillar
  'n909O125ln6MVQl3': ['montanha,ruina', 'm'], // Cave Worm
  '7oXQ2SzVVQ6FTpF1': ['colina,montanha', ''], // Chimera
  '0Q8c4GJKY3PQ8t6u': ['ruina', 'nm'], // Claw Knight
  '0alekGQXK8bLDxiN': ['estrada', ''], // Cleric
  'p4TbGsi817vPrize': ['ruina', 'm'], // Clockwork Cannoneer
  'RIAHxU3QPPdf4LzI': ['ruina', 'm'], // Clockwork Hunter
  'ONwux4gxalGX6uAl': ['ruina', 'm'], // Clockwork Scanner
  'K4Bst1DJhTYTUkoQ': ['ruina', 'm'], // Clockwork Soldier
  '45ExZrPAr5oGWejv': ['campo,colina', ''], // Cockatrice
  'zTBHty6gVYX3mQsy': ['pantano,rio', ''], // Crocodile
  'jaRz4ef1GQlkmOOO': ['assentamento,ruina', 'm'], // Cultist Mage
  'XfFFM7kFYx4zQTVM': ['', 'nm'], // Dark Behemoth
  'BsXBKAH5gfXiiWaE': ['assentamento', 'nm'], // Dark Imp
  'RLwXncQCu5aemfO8': ['assentamento', ''], // Dark Mage
  'bfjoeZu3LbaQZ65D': ['', 'nm'], // Devil Adjudicator
  '7modDwbUDyur2bBO': ['ruina', 'nm'], // Devil Gargoyle
  'vcqCnywmV978lAWV': ['', 'nm'], // Devil Knight
  'I7S1SD8UPC2HGtfm': ['', 'nm'], // Devil Legate
  'VYkZStoe9XBqQIqC': ['gelo,montanha', ''], // Drake
  '8G6x9lHJ7Ap7nLTj': ['deserto,estrada', ''], // Drifter
  'TQSXCloENJ1YK6xC': ['bosque,floresta', ''], // Dryad Archer
  'jVm875Vk7oGvDBxG': ['bosque,floresta', ''], // Dryad Mage
  'p6ZpUS7QU3pyF7g8': ['ruina', 'nm'], // Dullahan
  'OgEJvInZOadjEWqL': ['deserto', ''], // Efreeti
  'QRyuisei6vQkc6zQ': ['floresta', ''], // Elf Battlemage
  '2owB56XDfiOgPl0O': ['bosque', ''], // Elf Cleric
  'OednVkoe9oGhHhlC': ['floresta', ''], // Elf Lancer
  'U6yZGe4cggFxQcpo': ['floresta', 'n'], // Elf Shadow
  '59DqkzMBqctRNERm': ['bosque,floresta', ''], // Elf Sniper
  'anwMpZvk2icpAb9e': ['floresta', ''], // Elf Swordmaster
  'u914IgoyQPiOEh7r': ['deserto,floresta', ''], // Emperor Cobra
  'Eu02UoWyGVSfRv52': ['ruina', 'm'], // Eyeholder
  'FJY5rdFMyPWCxkHk': ['assentamento', ''], // Fanatic
  'gmZHAecRwI2KNiUD': ['bosque,floresta,mar', ''], // Feather Snake
  'cRmq3mvAbuvodW3g': ['deserto,ruina', 'm'], // Fire Orb
  'Vmz2HopdT7zRsFbg': ['ruina', 'm'], // Flayer
  'ttnz4CrR8SaEf13Z': ['ruina', 'm'], // Four Armed
  'xTmEn7iiCEep52k2': ['gelo', ''], // Frost Orb
  '4NNCnxFONhAt3VZw': ['montanha,ruina', 'm'], // Gargoyle
  'MciLArkc6dq9ZmBd': ['deserto,floresta', ''], // Gennayn
  '0GquDVv4WHNRIJNG': ['pantano,ruina', 'nm'], // Ghoul
  'qeIsV4rQrZXLkaNf': ['mar,rio', ''], // Giant Crab
  'VoSGROOwgkSvuSWs': ['floresta,pantano', ''], // Giant Flytrap
  'pLpIbzjoO6lH6C0h': ['pantano,rio', ''], // Giant Mosquito
  'TmnAdu5MyZrYmfCt': ['pantano', 'm'], // Giant Slime
  '3A4kM6hC7tB5dYp5': ['pantano,rio', ''], // Giant Toad
  'HQlnFt9cLSTFXMqj': ['bosque,campo,estrada', ''], // Goblin
  '3ua2uSjFUxXyg1w8': ['bosque,campo,estrada', ''], // Goblin Archer
  'ohZ1ckeEcOSG06e8': ['campo', ''], // Goblin Berserker
  'o3gTYbqKUPpuhW9x': ['bosque', ''], // Goblin Warlock
  'khONIEoX7pzZ4VG9': ['gelo,ruina', 'nm'], // Graveknight
  '6TXzYkMU2qkCirqI': ['', 'nm'], // Greater Dark Behemoth
  'AvWnDL7pSknV5D2Z': ['assentamento,estrada', ''], // Grenadier
  'JJkdYuGSjIXWwC0U': ['colina,gelo,montanha', ''], // Griffon
  'c7p4HZPXsLfCp00R': ['campo,colina,mar,montanha', ''], // Harpy
  'O2SVIBXzsR181tO8': ['ruina', 'nm'], // Hellhound
  '16OUfRlE8oROZFW9': ['ruina', 'nm'], // Hexeye
  'mOBsjA0Ufahyhwm2': ['gelo', ''], // Ice Mage
  'SHy1mEBgtZq2tx78': ['assentamento', ''], // Immolatist
  'k0ez2BpLMKVzTAU5': ['montanha,ruina', 'm'], // Iron Golem
  'UylE2Wlzm4oWZrGj': ['colina,montanha,ruina', 'm'], // Kobold Dagger
  'qy3BbbvYfXuwXOsT': ['colina,montanha', ''], // Kobold Mage
  'GA7boEtnGAQIZJ3f': ['colina,montanha', ''], // Kobold Spear
  'G6VOyUuQeWiTOgXM': ['deserto,mar,pantano', 'm'], // Lamia
  'gwPTTSS1ScrJhx9R': ['bosque,floresta', ''], // Leshy
  '1uIAHheoQr3iA5Yn': ['pantano,rio', ''], // Lizardfolk Ambusher
  'itHuyutACY1LeKx8': ['pantano,rio', ''], // Lizardfolk Heavy
  '34dWwRJfuJ9bXAKQ': ['pantano,rio', ''], // Lizardfolk Shaman
  'Nm7xTqZa9Vxb9rIo': ['bosque,campo', ''], // Mandragora
  'pJ9prZKdVq2TP6a2': ['mar,rio', ''], // Marid
  'QZzkWB1KRis23LZE': ['estrada', ''], // Medic
  'ykoqoPXSYnw5p59d': ['ruina', 'nm'], // Mephit
  'bQlJYRL0Gy6qzaod': ['assentamento,estrada', ''], // Mercenary
  'o63TwucfEOJsBgwr': ['ruina', 'm'], // Mimic
  'OXIeWKDRC8fkX2cB': ['colina,montanha', 'm'], // Minotaur
  'nCrC6Tz6itkn76qp': ['deserto,ruina', 'nm'], // Mummy
  'IhivFwocdFSipVXq': ['bosque,floresta,pantano', 'm'], // Myconid
  '5MvSJKyiEetbOmAn': ['colina,montanha', ''], // Ogre
  'cu9VumNEzAt0Awkp': ['campo,colina,estrada', ''], // Orc Hunter
  'P4TRhrVb82Flm4K1': ['colina', ''], // Orc Shaman
  'ZK67Dup420a57aFW': ['colina', ''], // Orc War Drummer
  's5e22HiV05vFNgbL': ['colina,montanha', ''], // Orc Warmaster
  'yBDUnmQgnfRAPQ77': ['campo,colina,estrada', ''], // Orc Warrior
  'RRpq4UYCH75IYUfR': ['estrada', ''], // Paladin
  'jp1JqpprNZOYHxwy': ['estrada,mar,rio', ''], // Pirate
  'sAAKYesiZbE9pOGG': ['campo', ''], // Pirrot
  'jwm8AfgbNeZkKd80': ['assentamento,deserto,estrada', ''], // Pistolero
  'XWndWe5aMhsgjqNo': ['bosque,floresta', ''], // Pixie
  '66aOGuPQMzr2Sk3A': ['ruina', 'm'], // Prophet
  'ECRVGizVTdvpp6u5': ['assentamento,ruina', 'm'], // Ratman
  'YShOZii5LUY2kUEl': ['assentamento', 'm'], // Ratman Archer
  'uWHQSgvOdtd8Kz5r': ['assentamento', 'm'], // Ratman Commando
  'z71TdfIh9JK9FnTO': ['assentamento', 'm'], // Ratman Heavy
  'JbD5K79T84gM1uh1': ['ruina', 'm'], // Ratman King
  'qNV8fljavgMQfvx8': ['assentamento', 'm'], // Ratman Rogue
  'Cb0wfKxftzb3DHVP': ['ruina', 'nm'], // Reaper
  'X4orgdHidUvIgGak': ['assentamento,estrada', ''], // Rifleman
  'vcsVWwytrSM224ng': ['ruina', 'm'], // Ritualist
  'cnE1VWOM0BQyx7gu': ['colina,gelo,montanha,ruina', 'm'], // Rock Golem
  '2ZVkVgrEi3ern8cc': ['ruina', 'm'], // Sacrificial
  't2v6FgSemvMZGTfB': ['deserto,rio', ''], // Salamander
  'vJnnSFgGGli9fUuh': ['deserto', ''], // Sand Tentacle
  'yFUvtsOEpMrIrk0V': ['deserto', ''], // Sand Wyvern
  'unL8HJTWX2Yp7qlX': ['deserto', ''], // Scorpion
  '4lCcIPK9bQeLbJFI': ['montanha', ''], // Shaitan
  '5KC2CcFmRZR7c7B3': ['floresta,pantano', ''], // Shambling Mound
  'gcOvDExaaw7nWCaI': ['ruina', 'm'], // Shield Crystal
  'oxnOQbkby4v36PV5': ['pantano,rio', 'nm'], // Skelegator
  'bebwkpuGCqlepRMc': ['ruina', 'nm'], // Skeletal Dragon
  'nMqDRXwGWfxV8tqG': ['gelo,ruina', 'nm'], // Skeleton
  'O1kX0UMOZXGuNm3w': ['mar,ruina', 'nm'], // Skeleton Bird
  'mu7zzgnrChS3HsZT': ['deserto,ruina', 'nm'], // Skeleton Predator
  'nwe0xN05q4twsrBk': ['ruina', 'nm'], // Skull Gazer
  'FLycdNGwCZgLdsPQ': ['floresta,pantano', 'nm'], // Skull Tree
  'HxFYwijWKrDpRIf0': ['pantano,ruina', 'm'], // Slime
  'tS26FnHzFM1qhlT1': ['mar,rio', ''], // Snapping Turtle
  'dF0MpS06lK58jryA': ['estrada', ''], // Sniper
  'Prsmg4YOhuJrQfw1': ['assentamento,estrada', ''], // Spearman
  'CvwgZwfbFF7inqaP': ['estrada', ''], // Spellshot
  'gzWmUpvTYHDQ3Ekr': ['bosque,floresta,ruina', 'nm'], // Spider
  'hfK6rTtGYGuQXh3p': ['ruina', 'm'], // Spiral Centurion
  'UwaqrPXnkG8iBFUs': ['assentamento', 'nm'], // Succubus
  'OsEn4aEj83Cq8Ld3': ['assentamento,estrada', ''], // Swordsman
  'GTOZIW1RHacZn7id': ['assentamento,estrada', 'n'], // Thief
  'f1ngpDKfQFK5f6LP': ['montanha,ruina', 'm'], // Thunder Gemstone
  'TWSmAnsdE0UGyL5k': ['bosque,floresta,pantano', 'm'], // Toxic Shroom
  'Pz9Q9Q2TDLBczaaF': ['bosque,floresta', ''], // Treant
  'XQZc557FPipKzz2g': ['deserto,estrada', ''], // Triggerbrand
  'IjFo28smVsHgZbuf': ['assentamento', 'nm'], // Vampire
  'yd82Y4F9NHcbVjEG': ['ruina', 'nm'], // Vampire Bat
  'ZBVAnwKxm6p8EIhp': ['deserto,estrada', ''], // Vanguard
  'A8Qb55oV3StZw4ER': ['bosque,floresta', 'n'], // Weretiger
  'IygB436Rc0FsvBK2': ['bosque,floresta', 'n'], // Werewolf
  'kKEeLCRGTccHax5L': ['assentamento', ''], // Whipper
  '94JtZ9YrQ1KoCg2W': ['gelo,montanha', ''], // Wind Gemstone
  'w2wkVmhhspk91qmd': ['bosque,campo,colina,estrada,gelo', ''], // Wolf
  'xCRCIiAbfrGFOWZz': ['bosque,campo,floresta', ''], // Wood Golem
  'IlhgTqmTbsci8wix': ['montanha', ''], // Wyvern
  '1QhDC7WbzVljDW77': ['pantano,ruina', 'nm'], // Zombie
};

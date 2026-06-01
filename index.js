const makeWASocket = require('@whiskeysockets/baileys').default
const { DisconnectReason, useMultiFileAuthState, downloadMediaMessage, delay } = require('@whiskeysockets/baileys')
const { Boom } = require('@hapi/boom')
const pino = require('pino')
const { Sticker, StickerTypes } = require('wa-sticker-formatter')

const logger = pino({ level: 'silent' })

async function startBot() {
    const { state, saveCreds } = await useMultiFileAuthState('session')

    const sock = makeWASocket({
        logger,
        auth: state,
        printQRInTerminal: false,
        browser: ['WA Bot', 'Chrome', '1.0.0']
    })

    sock.ev.on('creds.update', saveCreds)

    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, pairingCode } = update

        if (pairingCode) {
            console.log('=== KODE PAIRING:', pairingCode, '===')
            console.log('Buka WA > Setelan > Device Tertaut > Tautkan dengan nomor telepon')
        }

        if (connection === 'close') {
            const shouldReconnect = (lastDisconnect?.error)?.output?.statusCode!== DisconnectReason.loggedOut
            console.log('Koneksi putus, reconnect:', shouldReconnect)
            if (shouldReconnect) {
                await delay(3000)
                startBot()
            }
        } else if (connection === 'open') {
            console.log('Bot nyala! Kirim!menu buat test')
        }
    })

    sock.ev.on('messages.upsert', async ({ messages }) => {
        const msg = messages[0]
        if (!msg.message || msg.key.fromMe) return

        const from = msg.key.remoteJid
        const text = msg.message.conversation ||
                    msg.message.extendedTextMessage?.text || ''

        if (text.toLowerCase() === '!menu') {
            const menu = `🤖 *WA BOT MENU*

!menu - Lihat menu ini
!ping - Cek bot aktif
!owner - Info owner
!sticker - Reply gambar/video jadi sticker

Bot 24 jam di Railway 🔥`
            await sock.sendMessage(from, { text: menu })
        }

        if (text.toLowerCase() === '!ping') {
            await sock.sendMessage(from, { text: 'Pong! Bot aktif bro 🚀' })
        }

        if (text.toLowerCase() === '!owner') {
            await sock.sendMessage(from, { text: 'Owner bot: lu sendiri wkwk' })
        }

        if (text.toLowerCase() === '!sticker') {
            const quoted = msg.message.extendedTextMessage?.contextInfo?.quotedMessage
            if (quoted?.imageMessage || quoted?.videoMessage) {
                try {
                    await sock.sendMessage(from, { text: 'Sedang buat sticker...' })
                    const buffer = await downloadMediaMessage(
                        { message: quoted },
                        'buffer',
                        {},
                        { logger, reuploadRequest: sock.updateMediaMessage }
                    )
                    const sticker = new Sticker(buffer, {
                        pack: 'WA Bot',
                        author: 'Railway Bot',
                        type: StickerTypes.FULL,
                        quality: 50
                    })
                    const stickerBuffer = await sticker.toBuffer()
                    await sock.sendMessage(from, { sticker: stickerBuffer })
                } catch (e) {
                    await sock.sendMessage(from, { text: 'Gagal buat sticker bro 😅' })
                }
            } else {
                await sock.sendMessage(from, { text: 'Reply gambar/video dulu baru ketik!sticker' })
            }
        }
    })
}

startBot()
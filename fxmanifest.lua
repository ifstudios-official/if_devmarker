fx_version 'cerulean'
game 'gta5'

lua54 'yes'

author 'Arthur Fonseca'
description 'Simple marker creator with saved position and live preview'
version '1.0.0'

shared_script 'config.lua'
client_script 'client/main.lua'

ui_page 'html/index.html'

files {
    'html/index.html',
    'html/app.css',
    'html/app.js',
    'html/images/*.png',
}

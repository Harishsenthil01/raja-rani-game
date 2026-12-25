Pod::Spec.new do |s|
  s.name           = 'VoiceRelay'
  s.version        = '1.0.0'
  s.summary        = 'Voices over the game server, for players whose phones cannot reach each other directly'
  s.description    = s.summary
  s.license        = 'MIT'
  s.author         = 'Retro Game'
  s.homepage       = 'https://github.com/Harishsenthil01/retro-game'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = '**/*.{h,m,swift}'
end

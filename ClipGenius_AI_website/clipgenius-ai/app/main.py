[GENERAL]
Version=2

[DISPLAY]
;GPUAdapterInfo => Video adapter hash DeviceInstanceID
;GPUAdapterSelectMode => 0 select by index (GPUAdapter) / 1 select by GPUAdapterInfo
;InitialWindowPositionX/Y => -1 for centering
;FPSLimit => Limit the game's fps. Minimum of 30fps. Anything below will disable the fps limit.
;NVReflex. 0 : Disable, 1 : ReflexOn, 2 - ReflexWithBoost
;NVReflexIndicator => Enables the in-game latency metrics indication.
;Console => Enables the in-game console which is mapped to `/~. Will only work if the key is not already mapped.
GPUInfo=1073669245
GPUAdapter=0
GPUAdapterInfo=-738965488
GPUAdapterSelectMode=0
InitialWindowPositionX=8
InitialWindowPositionY=31
Brightness=74.000000
FPSLimit=165
NVReflex=0
NVReflexIndicator=0
Console=0

[HARDWARE_INFO]
GPUVendor=NVIDIA
GPUDeviceId=0x2702
GPUSubSysId=0x470219da
GPUDedicatedMemoryMB=16045
GPUScore=34717.000000
GPUScoreConf=0.800000
SystemMemoryMB=32557
CPUScore=10000.000000
HardwareNotificationEnable=1

[DISPLAY_SETTINGS]
;ResolutionXXX    => 0 for autodetection
;RefreshRate      => 0 will let DirectX pick it
;WindowMode       => 0 fullscreen / 1 windowed / 2 borderless
;AspectRatio      => 0 display / 1 resolution / 2..N as options
;VSync            => 0 disabled / 1 frame / 2 frames
;UseLetterbox     => 0 disabled / 1 enabled
;DefaultFOV       => Default vertical field of view (degrees)
Monitor=0
ResolutionWidth=1920
ResolutionHeight=1080
RefreshRate=359.985992
WindowMode=0
AspectRatio=5
VSync=0
UseLetterbox=0
DefaultFOV=86.000000
EnableAMDMultiDraw=1
EnableIntelMultiDraw=1

[QUALITY]
OverallQualityLevelName=Custom

[CUSTOM_QUALITY]
AntiAliasing=4
Atmospheric=-1
Geometry=1
Lighting=2
Shadow=1
Sharpness=20
Texture=3
VFX=4
TextureFiltering=0
Reflection=2
AO=0
LensEffects=0
DOF=0
AdaptiveRenderScalingTargetFPS=0
RenderScalingFactor=0
DLSSPerfQual=2
FSR2PerfQual=2
FSRPerfQual=2
TextureStreaming=3
TextureVRAMLimit=5
TemporalUpscalerMode=0
Upscaler=0

[READ_ONLY]
EngineSettingsVersion=2
DefaultValuesVersion=12

[INPUT]
RawInputMouseKeyboard=0
InvertAxisY=0
InvertMouseAxisY=0
Rumble=0
YawSensitivity=100
PitchSensitivity=100
DeadzoneLeftStick=5
DeadzoneRightStick=5
DeadzoneTriggerLeft=25
DeadzoneTriggerRight=25
DeadzoneSwitchInputStick=30
ControllerStickRotationCurve=0
MouseSensitivity=50
MouseYawSensitivity=9
MousePitchSensitivity=9
MouseSensitivityMultiplierUnit=0.020000
MouseScroll=0
XFactorAiming=0.020000
ToggleAim=0
ToggleAimGamepad=0
ToggleLean=1
ToggleSprint=1
ToggleCrouch=1
ToggleProne=1
ToggleWalk=0
ToggleDroneBoost=0
ToggleGadgetDeploymentGamepad=1
ToggleGadgetDeploymentKeyboard=1
AimDownSights=50
ADSGamepadUseSpecific=1
ADSGamepadSensitivityGlobal=45
ADSGamepadSensitivity1x=30
ADSGamepadSensitivity1xHalf=35
ADSGamepadSensitivity2x=40
ADSGamepadSensitivity2xHalf=40
ADSGamepadSensitivity3x=50
ADSGamepadSensitivity4x=50
ADSGamepadSensitivity5x=50
ADSGamepadSensitivity12x=50
ADSGamepadSensitivity8x=50
ADSGamepadMultiplierUnit=0.010000
AdvancedGamepadOptions=0
GamepadHorizontalFullTiltBoostModifier=50
GamepadVerticalFullTiltBoostModifier=50
FullTiltBoostRampupDelay=0.000000
GamepadFullTiltBoostRampupTime=0.350000
ADSGamepadHorizontalFullTiltBoostModifier=20
ADSGamepadVerticalFullTiltBoostModifier=15
ADSFullTiltBoostRampupDelay=0.250000
ADSGamepadFullTiltBoostRampupTime=1.000000
OuterDeadzoneRightStick=0
GamepadLookDampeningTime=0.000000
AimDownSightsMouse=50
ADSMouseUseSpecific=1
ADSMouseSensitivityGlobal=46
ADSMouseSensitivity1x=35
ADSMouseSensitivity1xHalf=65
ADSMouseSensitivity2x=76
ADSMouseSensitivity2xHalf=62
ADSMouseSensitivity3x=106
ADSMouseSensitivity4x=75
ADSMouseSensitivity5x=80
ADSMouseSensitivity12x=80
ADSMouseSensitivity8x=80
ADSMouseMultiplierUnit=0.020000
ControlSchemeIndex=0
ControllerInputDevice=1

[AUDIO]
;Dynamic Range mode: (0) Hi-Fi, (1) TV, (2) Night Mode
;VoiceChatCaptureMode => 0 Auto / 1 Manual / 2 Push to talk
SubtitleType=1
Subtitle=1
MasterVolume=60.000000
MenuMusicVolume=0.000000
InGameMusicVolume=0.000000
MenuSFXVolume=69.000000
InGameSFXVolume=60.000000
VoiceVolume=82.000000
DynamicRangeMode=0
MonoOutput=0
VoiceChatEnabled=0
VoiceChatPlaybackLevel=88
VoiceChatCaptureThresholdV2=30
VoiceChatCaptureMode=2
VoiceChatCaptureLevel=80
Mute=0
VoiceChatMuteAll=0
VoiceChatTeamOnly=1
AudioInputVoiceChatDevice=-1
AudioOutputVoiceChatDevice=2078607048
AudioOutputDevice=2078607048

[GAMEPLAY]
GameplayPingEnable=1

[ACCESSIBILITY]
AccessibilityColorMode=1
PositiveColorIndex=0
NegativeColorIndex=1
ObjectiveColorIndex=0
PingColorIndex=0
TeamColorAllyIndex=0
TeamColorEnemyIndex=2
StunVFXMode=0
TinnitusSFXMode=1
HearingFatigueAid=1

[ONLINE]
;DataCenterHint => 
;    default (ping based)
;    gamelift/ap-southeast-2
;    gamelift/ap-northeast-1
;    gamelift/ap-northeast-3
;    gamelift/ap-northeast-2
;    gamelift/ap-east-1
;    gamelift/ap-southeast-1
;    gamelift/ap-south-1
;    gamelift/eu-north-1
;    gamelift/eu-west-1
;    gamelift/eu-west-2
;    gamelift/eu-central-1
;    gamelift/eu-west-3
;    gamelift/eu-south-1
;    gamelift/af-south-1
;    gamelift/sa-east-1
;    gamelift/us-east-1
;    gamelift/us-east-2
;    gamelift/ca-central-1
;    gamelift/us-west-1
;    gamelift/us-west-2
;    playfab/uaenorth

;
;if UseProxyAutoDiscovery is set to true, http_proxy or https_proxy or all_proxy and no_proxy are going to be looked up and used for all http calls
DataCenterHint=default
UseProxyAutoDiscovery=0


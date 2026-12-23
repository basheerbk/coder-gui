# Default TinkerBit program: short blink, report the board, exit (under 1 s).
import tinkerbit

led = tinkerbit.Led()
led.blink(100, 2)
tinkerbit.info()

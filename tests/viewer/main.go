// Nakli Bedrock client: check karta hai ki resource pack aur animation player tak aate hain
package main

import (
	"fmt"
	"time"

	"github.com/sandertv/gophertunnel/minecraft"
	"github.com/sandertv/gophertunnel/minecraft/protocol/login"
	"github.com/sandertv/gophertunnel/minecraft/protocol/packet"
)

func main() {
	time.Sleep(3 * time.Second)
	d := minecraft.Dialer{IdentityData: login.IdentityData{DisplayName: "viewer"}}
	c, err := d.DialTimeout("raknet", "127.0.0.1:19132", 60*time.Second)
	if err != nil {
		fmt.Println("dial:", err)
		return
	}
	for _, p := range c.ResourcePacks() {
		fmt.Println("pack received:", p.Name(), p.Version(), "bytes", p.Len())
	}
	if err := c.DoSpawnTimeout(60 * time.Second); err != nil {
		fmt.Println("spawn:", err)
		return
	}
	fmt.Println("spawned")
	for {
		pk, err := c.ReadPacket()
		if err != nil {
			fmt.Println("read:", err)
			return
		}
		switch p := pk.(type) {
		case *packet.AnimateEntity:
			fmt.Println("animation packet:", p.Animation, "stop:", p.StopCondition, "controller:", p.Controller)
		case *packet.CameraInstruction:
			fmt.Println("camera packet received")
		}
	}
}

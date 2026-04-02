'use client'

import { useState, useEffect } from 'react'
import { Settings, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Slider } from '@/components/ui/slider'
import { toast } from 'sonner'

export function SettingsDialog() {
  const [isOpen, setIsOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [isSaving, setIsSaving] = useState(false)
  
  const [config, setConfig] = useState<{
    max_slides: number
    ai_model: string
    tts_voice: string
  }>({
    max_slides: 10,
    ai_model: 'gpt-4o',
    tts_voice: 'alloy',
  })

  useEffect(() => {
    if (isOpen) {
      fetchConfig()
    }
  }, [isOpen])

  const fetchConfig = async () => {
    setIsLoading(true)
    try {
      const response = await fetch('/api/config')
      if (response.ok) {
        const data = await response.json()
        setConfig({
          max_slides: data.max_slides,
          ai_model: data.ai_model || 'gpt-4o',
          tts_voice: data.tts_voice,
        })
      }
    } catch (error) {
      console.error('Failed to fetch config:', error)
    } finally {
      setIsLoading(false)
    }
  }

  const handleSave = async () => {
    setIsSaving(true)
    try {
      const response = await fetch('/api/config', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(config),
      })
      if (response.ok) {
        toast.success('Settings saved successfully')
        setIsOpen(false)
      } else {
        toast.error('Failed to save settings')
      }
    } catch (error) {
      console.error('Failed to save config:', error)
      toast.error('Failed to save settings')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button variant="outline" size="icon" className="rounded-full">
          <Settings className="w-5 h-5" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Application Settings</DialogTitle>
          <DialogDescription>
            Configure the AI model and presentation limits.
          </DialogDescription>
        </DialogHeader>
        
        {isLoading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="grid gap-6 py-4">
            <div className="grid gap-3">
              <div className="flex items-center justify-between">
                <Label htmlFor="max-slides">Max Slides per PPTX</Label>
                <span className="text-sm font-medium text-muted-foreground">
                  {config.max_slides}
                </span>
              </div>
              <Slider
                id="max-slides"
                min={1}
                max={50}
                step={1}
                value={[config.max_slides]}
                onValueChange={(val) => setConfig({ ...config, max_slides: val[0] })}
              />
              <p className="text-[12px] text-muted-foreground">
                Limit the number of slides processed to stay within API limits.
              </p>
            </div>
            
            <div className="grid gap-3">
              <Label htmlFor="voice">Voice Agent</Label>
              <Select
                value={config.tts_voice}
                onValueChange={(val) => setConfig({ ...config, tts_voice: val })}
              >
                <SelectTrigger id="voice">
                  <SelectValue placeholder="Select voice" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="alloy">Alloy (Neutral)</SelectItem>
                  <SelectItem value="ash">Ash (Cool)</SelectItem>
                  <SelectItem value="ballad">Ballad (Smooth)</SelectItem>
                  <SelectItem value="coral">Coral (Bright)</SelectItem>
                  <SelectItem value="echo">Echo (Confident)</SelectItem>
                  <SelectItem value="sage">Sage (Calm)</SelectItem>
                  <SelectItem value="shimmer">Shimmer (Clear)</SelectItem>
                  <SelectItem value="verse">Verse (Poetic)</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
        )}
        
        <DialogFooter>
          <Button variant="outline" onClick={() => setIsOpen(false)}>
            Cancel
          </Button>
          <Button onClick={handleSave} disabled={isSaving}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Save Changes
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

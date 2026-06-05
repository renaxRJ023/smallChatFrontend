import { io, Socket } from 'socket.io-client';
import { Component, ViewChild, ElementRef } from '@angular/core';
import { CommonModule, DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';


export interface UserChat {
  id: number;
  username: string;
  avatarText: string;
  avatarColor: string;
  lastMessage: string;
  lastMessageTime: string;
  unreadCount: number;
  isOnline: boolean;
}

export interface ChatMessage {
  id: number;
  text: string;
  senderId: number;
  receiverId: number;
  timestamp: Date;
}

// import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'app-root',
  imports: [
    // RouterOutlet,
    CommonModule, FormsModule, DatePipe],
  templateUrl: './app.component.html',
  styleUrl: './app.component.css'
})
export class AppComponent {
  title = 'smallChatFrontend';

  socket!: Socket;

  APIURL: string = 'https://smallchat.onrender.com/smallchat';
  WEBSOCKETURL: string = 'https://smallchat.onrender.com';
  // APIURL: string = 'http://localhost:2323/smallchat';
  // WEBSOCKETURL: string = 'http://localhost:2323';

  currentUserId = Number(localStorage.getItem('userId'));

  isMobileView = window.innerWidth <= 768;

  showChatList = true;

  searchQuery = '';

  selectedChat: any = null;

  filteredChatList: any[] = [];

  chatList: any[] = [];

  currentMessages: any[] = [];

  newMessageText = '';

  isTyping = false;

  private typingTimeout: any;

  @ViewChild('messagesContainer')
  private messagesContainer!: ElementRef;

  constructor(private http: HttpClient) { }

  ngOnInit(): void {

    this.loadUserList();

    window.addEventListener(
      'resize',
      this.onResize.bind(this)
    );

    this.initializeSocket();
  }

  initializeSocket(): void {

    this.socket = io(this.WEBSOCKETURL);

    this.socket.on('connect', () => {

      console.log(
        'Connected:',
        this.socket.id
      );

      this.socket.emit(
        'user_connected',
        this.currentUserId
      );
    });

    /**
     * Chat history
     */
    this.socket.on('chat_history', (history: any[]) => {

      this.currentMessages = history;

      setTimeout(() => {
        this.scrollToBottom();
      }, 100);
    });

    /**
     * New message
     */
    this.socket.on('new_message', (message: any) => {

      const isCurrentChat =
        this.selectedChat &&
        (
          (
            message.senderId === this.selectedChat.id &&
            message.receiverId === this.currentUserId
          )
          ||
          (
            message.senderId === this.currentUserId &&
            message.receiverId === this.selectedChat.id
          )
        );

      if (isCurrentChat) {

        this.currentMessages.push(message);

        if (
          message.receiverId === this.currentUserId &&
          message.senderId === this.selectedChat.id
        ) {

          this.socket.emit(
            'message_read',
            {
              messageId: message.id
            }
          );
        }

        setTimeout(() => {
          this.scrollToBottom();
        }, 50);
      }

      const chat = this.chatList.find(
        x =>
          x.id === message.senderId ||
          x.id === message.receiverId
      );

      if (
        chat &&
        message.senderId !== this.currentUserId
      ) {

        if (
          !this.selectedChat ||
          this.selectedChat.id !== message.senderId
        ) {
          chat.unreadCount =
            (chat.unreadCount || 0) + 1;
        }

        chat.lastMessage = message.text;
        chat.lastMessageTime = message.createdAt;
      }
    });

    /**
     * Read receipt
     */
    this.socket.on(
      'message_read',
      (data: any) => {

        const msg =
          this.currentMessages.find(
            x => x.id === data.messageId
          );

        if (msg) {
          msg.status = 'read';
        }
      }
    );

    /**
     * User online/offline
     */
    this.socket.on(
      'updateStatus',
      (data: any) => {

        const user =
          this.chatList.find(
            x => x.id === data.userId
          );

        if (user) {

          user.isOnline =
            data.isOnline;

          this.chatList =
            [...this.chatList];

          this.filteredChatList =
            [...this.chatList];
        }
      }
    );

    /**
     * Typing indicator
     */
    this.socket.on(
      'userTyping',
      (data: any) => {

        if (
          this.selectedChat &&
          this.selectedChat.id === data.senderId
        ) {

          this.isTyping = true;

          clearTimeout(
            this.typingTimeout
          );

          this.typingTimeout =
            setTimeout(() => {

              this.isTyping = false;

            }, 2500);
        }
      }
    );
  }

  loadUserList(): void {

    this.http
      .get(
        `${this.APIURL}/getusers/${this.currentUserId}`
      )
      .subscribe({
        next: (res: any) => {

          this.chatList =
            res.users || [];

          this.filteredChatList =
            [...this.chatList];
        }
      });
  }

  selectChat(chat: any): void {

    this.selectedChat = chat;

    this.socket.emit(
      'load_chat',
      {
        senderId: this.currentUserId,
        receiverId: chat.id
      }
    );

    chat.unreadCount = 0;

    if (this.isMobileView) {
      this.showChatList = false;
    }
  }

  sendMessage(): void {

    if (
      !this.selectedChat ||
      !this.newMessageText.trim()
    ) {
      return;
    }

    this.socket.emit(
      'send_message',
      {
        senderId: this.currentUserId,
        receiverId: this.selectedChat.id,
        text: this.newMessageText.trim()
      }
    );

    this.newMessageText = '';
  }

  onTyping(): void {

    if (!this.selectedChat) {
      return;
    }

    this.socket.emit(
      'typing',
      {
        senderId: this.currentUserId,
        receiverId: this.selectedChat.id
      }
    );
  }

  filterChats(): void {

    const query =
      this.searchQuery
        .toLowerCase()
        .trim();

    if (!query) {

      this.filteredChatList =
        [...this.chatList];

      return;
    }

    this.filteredChatList =
      this.chatList.filter(
        x =>
          x.username
            .toLowerCase()
            .includes(query)
      );
  }

  onResize(): void {

    this.isMobileView =
      window.innerWidth <= 768;

    if (!this.isMobileView) {
      this.showChatList = true;
    }
  }

  backToList(): void {

    if (this.isMobileView) {
      this.showChatList = true;
    }
  }

  ngAfterViewChecked(): void {
    this.scrollToBottom();
  }

  private scrollToBottom(): void {

    try {

      if (
        this.messagesContainer
      ) {

        this.messagesContainer
          .nativeElement
          .scrollTop =
          this.messagesContainer
            .nativeElement
            .scrollHeight;
      }

    } catch (e) {
      console.error(e);
    }
  }

  ngOnDestroy(): void {

    if (this.socket) {
      this.socket.disconnect();
    }
  }
}
